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
 *   SNAPSHOT_LIVE_ONLY set to "1" to refresh live-matches.json and exit (the
 *                      fast-interval job; everything else changes slowly)
 *
 * Writes only files the provider actually answered for. A failed fetch leaves
 * the previous file alone rather than blanking the mirror: stale data behind a
 * "Snapshot · stale" badge is better than a page with nothing to show.
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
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

/** Read the mirror's current copy of a file, or null when it is not there yet. */
async function readExisting(name) {
  try {
    const text = await readFile(path.join(OUT, `${name}.json`), 'utf8');
    const parsed = JSON.parse(text);
    return parsed?.payload ?? parsed ?? null;
  } catch {
    return null;
  }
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

  // ---- ESPN news, so the news section still has stories when ESPN is down ----
  // ESPN is public and needs no key; the shapes are normalised by the same
  // mapper the server route uses, so the mirror holds ready-to-render articles.
  const NEWS_FEEDS = [
    ['premier-league', 'soccer', 'eng.1'],
    ['champions-league', 'soccer', 'uefa.champions'],
    ['la-liga', 'soccer', 'esp.1'],
    ['serie-a', 'soccer', 'ita.1'],
    ['bundesliga', 'soccer', 'ger.1'],
    ['ligue-1', 'soccer', 'fra.1'],
    ['nba', 'basketball', 'nba'],
    ['nfl', 'football', 'nfl'],
  ];
  const ESPN_BASE = (process.env.ESPN_API_BASE || 'https://site.api.espn.com/apis/site/v2/sports').replace(/\/+$/, '');
  const FEED_LABELS = {
    'premier-league': 'Premier League',
    'champions-league': 'Champions League',
    'la-liga': 'La Liga',
    'serie-a': 'Serie A',
    bundesliga: 'Bundesliga',
    'ligue-1': 'Ligue 1',
    nba: 'NBA',
    nfl: 'NFL',
  };

  for (const [id, sport, league] of NEWS_FEEDS) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15_000);
    try {
      const res = await fetch(`${ESPN_BASE}/${sport}/${league}/news`, {
        headers: { accept: 'application/json', 'user-agent': 'todayscores/1.0 (+https://todayscores.hyper.co.ke)' },
        signal: controller.signal,
      });
      if (!res.ok) {
        failures.push(`news ${id}: HTTP ${res.status}`);
        continue;
      }
      const raw = await res.json();
      const articles = (Array.isArray(raw?.articles) ? raw.articles : [])
        .map((a) => ({
          id: String(a?.id ?? a?.nowId ?? a?.headline ?? '').slice(0, 80),
          headline: String(a?.headline ?? a?.title ?? '').trim(),
          description: String(a?.description ?? ''),
          published: String(a?.published ?? a?.lastModified ?? ''),
          ...(Array.isArray(a?.images) && a.images[0]?.url ? { image: a.images[0].url } : {}),
          ...(a?.byline ? { byline: String(a.byline) } : {}),
          ...(a?.links?.web?.href ? { url: String(a.links.web.href) } : {}),
          feedId: id,
          feedLabel: id,
        }))
        .filter((a) => a.headline);
      if (articles.length === 0) {
        // An empty answer is normal in the off-season. Preserve a copy that
        // still has stories, but do not leave a feed with no file at all: the
        // app treats a missing snapshot as a hard failure, so a league that has
        // simply published nothing would look broken forever.
        const existing = await readExisting(`news-${id}`);
        if (Array.isArray(existing?.articles) && existing.articles.length > 0) {
          console.log(`[snapshots] news ${id}: ESPN returned nothing, keeping ${existing.articles.length} mirrored stories`);
          continue;
        }
        console.log(`[snapshots] news ${id}: no articles from ESPN and no usable mirror — writing an empty feed`);
      }
      await write(`news-${id}`, {
        feed: { id, label: FEED_LABELS[id] ?? id },
        articles,
        updatedAt: new Date().toISOString(),
        via: 'espn',
      });
    } catch (err) {
      failures.push(`news ${id}: ${err?.name === 'AbortError' ? 'timed out' : String(err?.message || err)}`);
    } finally {
      clearTimeout(timer);
    }
  }

  // ---- live football scoreboards: the one file that has to be fresh ----
  //
  // This runs on its own, faster schedule (see refresh-live-snapshots.yml).
  // The rest of the mirror is catalogues and news, which change hourly at most;
  // live scores are worthless if they are 30 minutes old, so they get their own
  // job rather than dragging the whole refresh along every few minutes.
  //
  // The app demotes any `live` row older than 3 hours to FT, so writing a file
  // this job could not refresh would actively mislead. A failed fetch therefore
  // leaves the previous file untouched, and a file with nothing in progress is
  // only written when it actually has fixtures — never blanked.
  for (const date of [isoDate(today)]) {
    const qs = new URLSearchParams({ date, timezone: 'UTC', limit: '100' });
    const res = await get(`/football/matches?${qs}`);
    if (!res.ok) {
      console.warn(`[snapshots] live-matches ${date}: ${res.error}`);
      failures.push(`live-matches ${date}: ${res.error}`);
      continue;
    }
    let matches;
    try {
      const { mapMatch } = await import('../server/lib/highlightly.ts');
      matches = (rowsOf(res.data.data ?? res.data) ?? []).map((m) => mapMatch(m, 'UTC'));
    } catch (err) {
      console.warn(`[snapshots] live-matches ${date}: mapping failed (${String(err?.message || err)})`);
      failures.push(`live-matches ${date}: mapping failed (${String(err?.message || err)})`);
      continue;
    }
    if (matches.length === 0) {
      console.warn(`[snapshots] live-matches ${date}: provider returned no fixtures`);
      failures.push(`live-matches ${date}: provider returned no fixtures`);
      continue;
    }
    matches.sort((a, b) => {
      const order = { live: 0, halftime: 0, upcoming: 1, unknown: 2, postponed: 3, cancelled: 4, finished: 5 };
      return (order[a.status] ?? 9) - (order[b.status] ?? 9);
    });
    const inProgress = matches.filter((m) => m.status === 'live' || m.status === 'halftime').length;
    await write('live-matches', {
      matches,
      count: matches.length,
      liveCount: inProgress,
      date,
      timezone: 'UTC',
      updatedAt: new Date().toISOString(),
      source: 'highlightly',
      cached: false,
    });
    console.log(`[snapshots] live-matches ${date}: ${matches.length} fixtures, ${inProgress} in progress`);
  }

  if (process.env.SNAPSHOT_LIVE_ONLY === '1') {
    console.log('[snapshots] SNAPSHOT_LIVE_ONLY=1 — stopping after the live pass');
    return;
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
  const attempted = dates.length * 2 + 2 + NEWS_FEEDS.length + 1; // +1 = live matches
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
