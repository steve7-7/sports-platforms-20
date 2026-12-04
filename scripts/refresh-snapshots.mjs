/**
 * refresh-snapshots.mjs — keep the fallback mirror in step with the provider.
 *
 * The site is a static SPA on GitHub Pages: there is no always-on server, so
 * the browser calls the provider relay directly. When that call fails (quota,
 * a blocked network, a provider hiccup) the last leg is a JSON mirror in this
 * repo's `sports-snapshots` branch.
 *
 * That mirror only stays useful if something refreshes it. Historically the
 * only writer was `npm run dev` on a developer machine, so the mirror froze on
 * whatever the last local session saw. A game captured mid-third-quarter then
 * kept saying "LIVE" for days, and every date served the same day's fixtures.
 *
 * This script is run on a schedule by .github/workflows/refresh-snapshots.yml.
 * It asks the provider for *today*, for the day either side (so a viewer whose
 * local date differs from UTC still gets their day), and writes each dated file
 * under its own date — never one day's games copied to another date's file.
 *
 *   node scripts/refresh-snapshots.mjs
 *
 * Env:
 *   SPORTS_API_KEY     provider key (required; skips quietly when absent)
 *   SPORTS_API_BASE    default https://sports.highlightly.net
 *   SPORTS_API_HOST    optional RapidAPI host header
 *   SNAPSHOT_OUT_DIR   default .snapshots
 *
 * Writes only files the provider actually answered for. A failed fetch leaves
 * the previous file alone rather than blanking the mirror: stale data behind a
 * "Snapshot · stale" badge is better than a page with nothing to show.
 */
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

const BASE = (process.env.SPORTS_API_BASE || 'https://sports.highlightly.net').replace(/\/+$/, '');
const OUT = process.env.SNAPSHOT_OUT_DIR || '.snapshots';
const KEY = (process.env.SPORTS_API_KEY || '').trim();
const HOST = (process.env.SPORTS_API_HOST || '').trim();

if (!KEY) {
  console.log('[snapshots] SPORTS_API_KEY not set — nothing to refresh');
  process.exit(0);
}

function isoDate(d) {
  return d.toISOString().slice(0, 10);
}

async function get(pathAndQuery) {
  const headers = { 'x-rapidapi-key': KEY, accept: 'application/json' };
  if (HOST) headers['x-rapidapi-host'] = HOST;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20_000);
  try {
    const res = await fetch(`${BASE}${pathAndQuery}`, { headers, signal: controller.signal });
    if (!res.ok) {
      const detail = (await res.text()).slice(0, 200);
      return { ok: false, status: res.status, error: `HTTP ${res.status}: ${detail}` };
    }
    return { ok: true, data: await res.json() };
  } catch (err) {
    return { ok: false, status: 0, error: err?.name === 'AbortError' ? 'timed out' : String(err?.message || err) };
  } finally {
    clearTimeout(timer);
  }
}

/** Rows can arrive bare, wrapped in `data`, or nested one level deeper. */
function rowsOf(payload) {
  if (Array.isArray(payload)) return payload;
  if (payload && Array.isArray(payload.data)) return payload.data;
  return null;
}

/** Write an envelope in the shape the app's snapshot reader expects. */
async function write(name, payload) {
  const body = {
    updatedAt: new Date().toISOString(),
    via: 'scheduled-refresh',
    payload,
  };
  await writeFile(path.join(OUT, `${name}.json`), JSON.stringify(body, null, 0), 'utf8');
  const count = Array.isArray(payload) ? payload.length : undefined;
  console.log(`[snapshots] wrote ${name}.json${count !== undefined ? ` (${count} rows)` : ''}`);
}

async function main() {
  await mkdir(OUT, { recursive: true });

  const today = new Date();
  const yesterday = new Date(today.getTime() - 86_400_000);
  const tomorrow = new Date(today.getTime() + 86_400_000);
  const dates = [isoDate(yesterday), isoDate(today), isoDate(tomorrow)];

  const failures = [];

  // ---- basketball scoreboards, one file per date ----
  for (const date of dates) {
    const qs = new URLSearchParams({ date, timezone: 'UTC', limit: '100' });
    const res = await get(`/basketball/matches?${qs}`);
    if (!res.ok) {
      failures.push(`basketball ${date}: ${res.error}`);
      continue;
    }
    const rows = rowsOf(res.data);
    if (!rows) {
      failures.push(`basketball ${date}: unrecognised payload`);
      continue;
    }
    // Keep the provider's raw envelope so the client normalises it the same way
    // it does a relay response.
    await write(`basketball-matches-${date}`, rows);
  }

  // ---- NFL / college football scoreboards ----
  for (const date of dates) {
    const qs = new URLSearchParams({ date, timezone: 'UTC', limit: '100' });
    const res = await get(`/american-football/matches?${qs}`);
    if (!res.ok) {
      failures.push(`american-football ${date}: ${res.error}`);
      continue;
    }
    const rows = rowsOf(res.data);
    if (!rows) {
      failures.push(`american-football ${date}: unrecognised payload`);
      continue;
    }
    await write(`american-football-matches-${date}`, rows);
  }

  // ---- slow-changing catalogues: cheap, and they are what the pages rank for ----
  const leagues = await get('/basketball/leagues?limit=100&offset=0');
  if (leagues.ok && rowsOf(leagues.data)) {
    await write('basketball-leagues', rowsOf(leagues.data));
  } else if (!leagues.ok) {
    failures.push(`basketball-leagues: ${leagues.error}`);
  }

  const countries = await get('/basketball/countries');
  if (countries.ok && rowsOf(countries.data)) {
    await write('basketball-countries', rowsOf(countries.data));
  } else if (!countries.ok) {
    failures.push(`basketball-countries: ${countries.error}`);
  }

  if (failures.length) {
    console.warn(`[snapshots] ${failures.length} fetch(es) failed:`);
    for (const f of failures) console.warn(`  - ${f}`);
  }

  // A total blackout means the key or the plan is wrong; fail the job so the
  // schedule reports it instead of silently publishing nothing forever.
  const attempted = dates.length * 2 + 2;
  if (failures.length === attempted) {
    console.error('[snapshots] every fetch failed — check SPORTS_API_KEY and the plan');
    process.exit(1);
  }
  console.log(`[snapshots] done: ${attempted - failures.length}/${attempted} fetches ok`);
}

main().catch((err) => {
  console.error('[snapshots] unexpected failure:', err);
  process.exit(1);
});
