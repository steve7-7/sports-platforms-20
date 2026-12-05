import type { RequestHandler } from "express";
import {
  ESPN_SOCCER_LEAGUES,
  espnScoreboardPath,
  findEspnSoccerLeague,
  mapEspnScoreboard,
} from "../../shared/espn-matches";
import { createCache, publishToGithubSnapshot } from "../lib/highlightly-client";

/**
 * ESPN football scoreboards.
 *
 * This is an **additional** source, not a replacement. The Highlightly routes
 * (`/api/live-matches`, `/api/basketball/*`, `/api/american-football/*`) are
 * untouched and stay first in every chain; this endpoint exists so that when
 * they fail the app still has football to show.
 *
 * Path: GET /api/espn/scoreboard?league=eng.1&dates=2026-12-05
 *       GET /api/espn/scoreboards            (all covered leagues, merged)
 *
 * ESPN sends no CORS headers, so the browser cannot call it directly: this
 * route is the hop. It returns the same normalised `LiveMatch` shape the rest
 * of the app uses, so no component needs to know ESPN was involved.
 */

const ESPN_BASE = (
  process.env.ESPN_API_BASE || "https://site.api.espn.com/apis/site/v2/sports"
).replace(/\/+$/, "");

// Scores move by the minute during a match; 30s matches the Highlightly cache.
const scoreboardCache = createCache<{ matches: unknown[]; fetchedAt: string }>(30_000);
const ESPN_TIMEOUT_MS = 10_000;

async function fetchScoreboard(slug: string, dates?: string): Promise<unknown> {
  const query = dates ? `?dates=${encodeURIComponent(dates)}` : "";
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ESPN_TIMEOUT_MS);
  try {
    const res = await fetch(`${ESPN_BASE}/${espnScoreboardPath(slug)}${query}`, {
      headers: {
        accept: "application/json",
        "user-agent": "todayscores/1.0 (+https://todayscores.hyper.co.ke)",
      },
      signal: controller.signal,
    });
    if (!res.ok) {
      const detail = (await res.text()).slice(0, 200);
      throw new Error(`ESPN returned HTTP ${res.status}: ${detail}`);
    }
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

function isoDates(value: unknown): string | undefined {
  const raw = String(value ?? "").trim();
  // ESPN wants YYYYMMDD or YYYY-MM-DD; accept the dashed form we use elsewhere.
  if (!raw) return undefined;
  if (/^\d{8}$/.test(raw)) return raw;
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw.replace(/-/g, "");
  return undefined;
}

/** One league's scoreboard. */
export const getEspnScoreboardHandler: RequestHandler = async (req, res) => {
  const league = findEspnSoccerLeague(String(req.query.league ?? ""));
  if (!league) {
    return res.status(400).json({
      error: `Unknown ESPN league "${String(req.query.league ?? "")}"`,
      supported: ESPN_SOCCER_LEAGUES.map((l) => l.slug),
      code: "BAD_REQUEST",
    });
  }

  const dates = isoDates(req.query.dates ?? req.query.date);
  const cacheKey = `${league.slug}:${dates ?? "today"}`;

  const cached = scoreboardCache.get(cacheKey);
  if (cached && String(req.query.refresh ?? "") !== "1") {
    return res.json({ ...cached, league, cached: true });
  }

  try {
    const raw = await fetchScoreboard(league.slug, dates);
    const mapped = mapEspnScoreboard(raw, { leagueName: league.name });
    const payload = { ...mapped, league, fetchedAt: new Date().toISOString() };

    scoreboardCache.set(cacheKey, payload);
    void publishToGithubSnapshot(`espn-scoreboard-${league.slug}`, mapped);

    return res.json(payload);
  } catch (err) {
    const message =
      (err as Error)?.name === "AbortError"
        ? "ESPN took too long to respond"
        : (err as Error)?.message || "ESPN could not be reached";
    console.warn(`[espn] ${league.slug}: ${message}`);

    // A cached scoreboard beats an empty page, same as everywhere else here.
    if (cached) return res.json({ ...cached, league, cached: true, upstreamError: message });

    return res.status(502).json({
      error: "ESPN scores are unavailable right now",
      detail: message,
      code: "ESPN_UNAVAILABLE",
    });
  }
};

/**
 * Every covered league at once, merged.
 *
 * The whole point of this route is resilience: it is called when Highlightly
 * is unavailable, and one league failing must not empty the response. Partial
 * failures are reported alongside whatever succeeded.
 */
export const getEspnScoreboardsHandler: RequestHandler = async (req, res) => {
  const dates = isoDates(req.query.dates ?? req.query.date);

  const results = await Promise.all(
    ESPN_SOCCER_LEAGUES.map(async (league) => {
      const cacheKey = `${league.slug}:${dates ?? "today"}`;
      const cached = scoreboardCache.get(cacheKey);
      if (cached) return { league, matches: cached.matches as never[], fromCache: true };

      try {
        const raw = await fetchScoreboard(league.slug, dates);
        const mapped = mapEspnScoreboard(raw, { leagueName: league.name });
        scoreboardCache.set(cacheKey, { ...mapped, fetchedAt: new Date().toISOString() });
        return { league, matches: mapped.matches, fromCache: false };
      } catch {
        return { league, matches: [] as never[], failed: true };
      }
    }),
  );

  const matches = results.flatMap((r) => r.matches);
  const liveCount = matches.filter(
    (m) => (m as { status?: string }).status === "live" || (m as { status?: string }).status === "halftime",
  ).length;
  const failed = results.filter((r) => "failed" in r && r.failed).map((r) => r.league.slug);

  // Only a total blackout is a failure; partial coverage is the point.
  if (matches.length === 0 && failed.length === ESPN_SOCCER_LEAGUES.length) {
    return res.status(502).json({
      error: "ESPN scores are unavailable right now",
      code: "ESPN_UNAVAILABLE",
    });
  }

  return res.json({
    matches,
    count: matches.length,
    liveCount,
    leagues: results.map((r) => r.league.slug),
    ...(failed.length ? { failed } : {}),
    fetchedAt: new Date().toISOString(),
    via: "espn",
  });
};
