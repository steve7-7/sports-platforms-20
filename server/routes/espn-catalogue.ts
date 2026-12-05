import type { RequestHandler } from "express";
import type { LiveMatch } from "../../shared/sports-core";
import {
  ESPN_SPORTS,
  ESPN_LEAGUE_SEED,
  discoverEspnCatalogue,
  espnSportScoreboardPath,
  findEspnSport,
  leagueNameFromPayload,
  mergeCatalogue,
  type EspnLeagueRef,
} from "../../shared/espn-catalogue";
import { mapEspnScoreboard } from "../../shared/espn-matches";
import { createCache } from "../lib/highlightly-client";

/**
 * The full ESPN catalogue — every sport, every league.
 *
 * Dev-server counterpart of `supabase/functions/sports-espn-catalogue`. The
 * edge function is what production uses; this exists so `npm run dev` serves
 * the same shapes and the client has one code path in both environments.
 *
 * Paths:
 *   GET /api/espn/catalogue?list=1           the league catalogue
 *   GET /api/espn/catalogue?sport=basketball every league in one sport
 *   GET /api/espn/catalogue?league=nba       one league (add &sport= to clarify)
 *   GET /api/espn/catalogue                  everything
 *
 * Cost control mirrors the edge function: leagues with no fixtures are parked
 * for ten minutes instead of being re-fetched on every request, and upstream
 * concurrency is capped so a full sweep does not open hundreds of sockets.
 */

const SITE_BASE = (
  process.env.ESPN_API_BASE || "https://site.api.espn.com/apis/site/v2/sports"
).replace(/\/+$/, "");
const CORE_BASE = (
  process.env.ESPN_CORE_API_BASE || "https://sports.core.api.espn.com/v2/sports"
).replace(/\/+$/, "");

const EMPTY_TTL_MS = 10 * 60 * 1000;
const SCOREBOARD_TTL_MS = 30 * 1000;
const CONCURRENCY = 8;
const UPSTREAM_TIMEOUT_MS = 12_000;

const catalogueCache = createCache<{ leagues: EspnLeagueRef[]; failed: string[] }>(6 * 60 * 60 * 1000);
const scoreboardCache = createCache<{ matches: LiveMatch[]; liveCount: number; name: string }>(SCOREBOARD_TTL_MS);
const emptyAt = new Map<string, number>();

const keyOf = (sport: string, slug: string) => `${sport}/${slug}`;

async function fetchJson(url: string): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), UPSTREAM_TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      headers: { accept: "application/json", "user-agent": "todayscores/1.0 (+https://todayscores.hyper.co.ke)" },
      signal: controller.signal,
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

/** Run `worker` over `items` with a bounded number in flight. */
async function mapLimit<T, R>(items: T[], limit: number, worker: (item: T) => Promise<R>): Promise<R[]> {
  const results = new Array<R>(items.length);
  let next = 0;
  const runners = Array.from({ length: Math.min(limit, items.length) }, async () => {
    for (;;) {
      const i = next++;
      if (i >= items.length) return;
      results[i] = await worker(items[i]);
    }
  });
  await Promise.all(runners);
  return results;
}

async function getCatalogue(force = false): Promise<{ leagues: EspnLeagueRef[]; failed: string[] }> {
  const cached = catalogueCache.get("all");
  if (cached && !force) return cached;

  const { leagues: discovered, failed } = await discoverEspnCatalogue(fetch, { base: CORE_BASE });
  const leagues = mergeCatalogue(discovered);
  const result = { leagues, failed };
  // Never cache an empty sweep: a catalogue outage must not become permanent.
  if (leagues.length > 0) catalogueCache.set("all", result);
  return result;
}

/**
 * `explicit` marks a request for one named league.
 *
 * The empty-league short-circuit exists to make a 360-league sweep affordable.
 * It must not apply when a caller asks for a specific league: silently
 * answering "no matches" for something the user named, without asking ESPN, is
 * wrong — the previous sweep may have run when that league was out of season.
 */
async function getScoreboard(
  sport: string,
  slug: string,
  explicit = false,
): Promise<{ matches: LiveMatch[]; liveCount: number; name: string; error?: string }> {
  const key = keyOf(sport, slug);
  const emptySince = emptyAt.get(key);
  if (!explicit && emptySince && Date.now() - emptySince < EMPTY_TTL_MS) {
    return { matches: [], liveCount: 0, name: slug };
  }

  const cached = scoreboardCache.get(key);
  if (cached) return cached;

  try {
    const payload = await fetchJson(`${SITE_BASE}/${espnSportScoreboardPath({ sport, league: slug })}`);
    const name = leagueNameFromPayload(payload, slug);
    const mapped = mapEspnScoreboard(payload, { leagueName: name });
    const entry = { matches: mapped.matches, liveCount: mapped.liveCount, name };
    scoreboardCache.set(key, entry);
    if (mapped.matches.length === 0) emptyAt.set(key, Date.now());
    else emptyAt.delete(key);
    return entry;
  } catch (err) {
    // A stale score beats a missing one.
    if (cached) return cached;
    return { matches: [], liveCount: 0, name: slug, error: (err as Error)?.message ?? "unknown error" };
  }
}

const isLive = (m: LiveMatch) => m.status === "live" || m.status === "halftime";

export const getEspnCatalogueHandler: RequestHandler = async (req, res) => {
  const listOnly = String(req.query.list ?? "") === "1";
  const sport = String(req.query.sport ?? "").trim().toLowerCase();
  const league = String(req.query.league ?? "").trim();
  const force = String(req.query.refresh ?? "") === "1";

  try {
    if (listOnly) {
      const { leagues, failed } = await getCatalogue(force);
      return res.json({
        leagues,
        count: leagues.length,
        sports: ESPN_SPORTS,
        ...(failed.length ? { failed } : {}),
        via: "espn",
      });
    }

    if (league) {
      let resolvedSport = sport;
      if (!resolvedSport) {
        // A slug could exist in several sports, so prefer football when several
        // match and report which sport was chosen rather than guessing silently.
        const { leagues } = await getCatalogue(false);
        const hits = leagues.filter((l) => l.slug === league);
        const picked = hits.find((l) => l.sport === "soccer") ?? hits[0];
        if (!picked) {
          return res.status(400).json({
            error: `Unknown ESPN league "${league}"`,
            code: "BAD_REQUEST",
            hint: "pass ?sport= to disambiguate",
          });
        }
        resolvedSport = picked.sport;
      }
      const entry = await getScoreboard(resolvedSport, league, true);
      return res.json({
        sport: resolvedSport,
        league: { sport: resolvedSport, slug: league, name: entry.name },
        matches: entry.matches,
        count: entry.matches.length,
        liveCount: entry.liveCount,
        ...(entry.error ? { detail: entry.error } : {}),
        via: "espn",
      });
    }

    if (sport) {
      if (!findEspnSport(sport)) {
        return res.status(400).json({
          error: `Unknown ESPN sport "${sport}"`,
          supported: ESPN_SPORTS.map((s) => s.slug),
          code: "BAD_REQUEST",
        });
      }
      const { leagues } = await getCatalogue(false);
      const forSport = leagues.filter((l) => l.sport === sport);
      const entries = await mapLimit(forSport, CONCURRENCY, (l) => getScoreboard(l.sport, l.slug));
      const matches = entries.flatMap((e) => e.matches);
      const failed = forSport.filter((_, i) => entries[i].error).map((l) => l.slug);
      return res.json({
        sport,
        leagues: forSport.length,
        matches,
        count: matches.length,
        liveCount: matches.filter(isLive).length,
        ...(failed.length ? { failed } : {}),
        via: "espn",
      });
    }

    const { leagues, failed: catalogueFailed } = await getCatalogue(false);
    if (leagues.length === 0) {
      return res.status(502).json({ error: "ESPN catalogue is unavailable right now", code: "ESPN_UNAVAILABLE" });
    }
    const entries = await mapLimit(leagues, CONCURRENCY, (l) => getScoreboard(l.sport, l.slug));
    const matches = entries.flatMap((e) => e.matches);
    const failed = leagues.filter((_, i) => entries[i].error).map((l) => keyOf(l.sport, l.slug));
    if (matches.length === 0 && failed.length === leagues.length) {
      return res.status(502).json({ error: "ESPN scores are unavailable right now", code: "ESPN_UNAVAILABLE" });
    }
    return res.json({
      matches,
      count: matches.length,
      liveCount: matches.filter(isLive).length,
      leagues: leagues.length,
      sports: [...new Set(leagues.map((l) => l.sport))].length,
      ...(failed.length ? { failed } : {}),
      ...(catalogueFailed.length ? { catalogueFailed } : {}),
      via: "espn",
    });
  } catch (err) {
    return res.status(502).json({
      error: "ESPN catalogue could not be read",
      detail: (err as Error)?.message,
      code: "ESPN_UNAVAILABLE",
    });
  }
};

/** The bundled seed, handy for a health check and for tests. */
export const getEspnCatalogueSeedHandler: RequestHandler = (_req, res) => {
  res.json({
    leagues: ESPN_LEAGUE_SEED,
    count: ESPN_LEAGUE_SEED.length,
    sports: ESPN_SPORTS,
    via: "seed",
  });
};
