import type { RequestHandler } from "express";
import type {
  AmericanFootballMatchesResponse,
  AmericanFootballStandingsResponse,
} from "../../shared/sports-core";
import {
  buildAmericanFootballMatches,
  buildAmericanFootballStandings,
} from "../../shared/sports-core";
import {
  createCache,
  describeUpstreamFailure,
  fetchFromGithubSnapshot,
  fetchFromRelaySnapshot,
  fetchViaRelay,
  highlightlyFetch,
  publishToGithubSnapshot,
} from "../lib/highlightly-client";

// Scores move once a minute during a game; standings move once a game night.
const matchesCache = createCache<AmericanFootballMatchesResponse>(45 * 1000);
const standingsCache = createCache<AmericanFootballStandingsResponse>(30 * 60 * 1000);

/**
 * American football lives under its own provider namespace. Every path here
 * starts with `/american-football`; the football routes must never see these.
 */
const AF = "/american-football";

function numericId(value: string | string[] | undefined): string | null {
  const s = String(value ?? "").trim();
  return /^\d+$/.test(s) ? s : null;
}

/** Only accept a real ISO date; the provider silently returns nothing otherwise. */
function isoDate(value: unknown): string | null {
  const s = String(value ?? "").trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
  const parsed = new Date(`${s}T00:00:00Z`);
  return Number.isNaN(parsed.getTime()) ? null : s;
}

function safeTimezone(value: unknown): string {
  const tz = String(value ?? "").trim();
  if (!tz) return "UTC";
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return tz;
  } catch {
    return "UTC";
  }
}

function todayIn(timezone: string): string {
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: timezone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

async function mirror(name: string, payload: unknown) {
  try {
    await publishToGithubSnapshot(name, payload);
  } catch {
    /* best effort */
  }
}

/**
 * GET /api/american-football/matches
 * ?date=YYYY-MM-DD&leagueType=NFL&season=2026&timezone=&limit=
 *
 * The provider needs at least one primary filter; a date is the natural
 * default so the scoreboard always has a day to show.
 */
export const getAmericanFootballMatchesHandler: RequestHandler = async (req, res) => {
  const timezone = safeTimezone(req.query.timezone);
  const date = isoDate(req.query.date) ?? todayIn(timezone);
  const limit = Math.min(Math.max(Number.parseInt(String(req.query.limit ?? "100"), 10) || 100, 1), 100);
  const leagueType = String(req.query.leagueType ?? "").trim().slice(0, 20);
  const season = numericId(req.query.season as string | undefined);

  const params = new URLSearchParams({ date, timezone, limit: String(limit) });
  // `league` upstream separates professional from college.
  if (leagueType) params.set("league", leagueType);
  if (season) params.set("season", season);

  const cacheKey = params.toString();
  if (String(req.query.refresh ?? "") !== "1") {
    const cached = matchesCache.get(cacheKey);
    if (cached) return res.json({ ...cached, cached: true });
  }

  const direct = await highlightlyFetch<unknown>(`${AF}/matches?${params}`, { revalidateSeconds: 45 });
  if (direct.ok && direct.data) {
    const payload = buildAmericanFootballMatches(direct.data, { date, timezone, via: "server" });
    // The provider answered. An empty day is a real answer — a Tuesday in
    // June — so it must not trigger the snapshot fallback, which would
    // replace a correct "nothing today" with an unrelated day's scores.
    matchesCache.set(cacheKey, payload);
    void mirror(`american-football-matches-${date}`, payload);
    return res.json(payload);
  }

  const relayParams: Record<string, string> = { date, timezone, limit: String(limit) };
  if (leagueType) relayParams.leagueType = leagueType;
  if (season) relayParams.season = season;

  const relay = await fetchViaRelay<unknown>("af-matches", relayParams);
  if (relay?.data) {
    const payload = buildAmericanFootballMatches(relay.data, { date, timezone, via: "relay" });
    matchesCache.set(cacheKey, payload);
    return res.json(payload);
  }

  for (const via of ["relay-snapshot", "github-snapshot"] as const) {
    const snapshot =
      via === "relay-snapshot"
        ? await fetchFromRelaySnapshot<unknown>(`american-football-matches-${date}`)
        : await fetchFromGithubSnapshot<unknown>(`american-football-matches-${date}`);
    // A snapshot is accepted on shape, not on having rows: a captured empty day
    // is still a better answer than "unavailable".
    if (snapshot) {
      const payload = buildAmericanFootballMatches(snapshot, { date, timezone, via });
      matchesCache.set(cacheKey, payload);
      return res.json(payload);
    }
  }

  return res
    .status(502)
    .json({ ...describeUpstreamFailure(direct), code: "AMERICAN_FOOTBALL_MATCHES_UNAVAILABLE" });
};

/**
 * GET /api/american-football/standings?leagueType=NFL&season=2026&limit=100
 *
 * The provider returns one block per conference, each carrying its own team
 * rows; the builder turns those into named groups.
 */
export const getAmericanFootballStandingsHandler: RequestHandler = async (req, res) => {
  const leagueType = String(req.query.leagueType ?? "NFL").trim().slice(0, 20) || "NFL";
  const season = numericId(req.query.season as string | undefined);
  const limit = Math.min(Math.max(Number.parseInt(String(req.query.limit ?? "100"), 10) || 100, 1), 100);

  const params = new URLSearchParams({ leagueType, limit: String(limit) });
  if (season) params.set("year", season);

  const cacheKey = params.toString();
  if (String(req.query.refresh ?? "") !== "1") {
    const cached = standingsCache.get(cacheKey);
    if (cached) return res.json({ ...cached, cached: true });
  }

  const direct = await highlightlyFetch<unknown>(`${AF}/standings?${params}`, {
    revalidateSeconds: 1800,
  });
  if (direct.ok && direct.data) {
    const payload = buildAmericanFootballStandings(direct.data, {
      leagueType,
      season: season ? Number(season) : undefined,
      via: "server",
    });
    standingsCache.set(cacheKey, payload);
    void mirror(`american-football-standings-${leagueType}`, payload);
    return res.json(payload);
  }

  const relayParams: Record<string, string> = { leagueType, limit: String(limit) };
  if (season) relayParams.season = season;

  const relay = await fetchViaRelay<unknown>("af-standings", relayParams);
  if (relay?.data) {
    const payload = buildAmericanFootballStandings(relay.data, {
      leagueType,
      season: season ? Number(season) : undefined,
      via: "relay",
    });
    standingsCache.set(cacheKey, payload);
    return res.json(payload);
  }

  for (const via of ["relay-snapshot", "github-snapshot"] as const) {
    const snapshot =
      via === "relay-snapshot"
        ? await fetchFromRelaySnapshot<unknown>(`american-football-standings-${leagueType}`)
        : await fetchFromGithubSnapshot<unknown>(`american-football-standings-${leagueType}`);
    if (snapshot) {
      const payload = buildAmericanFootballStandings(snapshot, {
        leagueType,
        season: season ? Number(season) : undefined,
        via,
      });
      standingsCache.set(cacheKey, payload);
      return res.json(payload);
    }
  }

  return res
    .status(502)
    .json({ ...describeUpstreamFailure(direct), code: "AMERICAN_FOOTBALL_STANDINGS_UNAVAILABLE" });
};
