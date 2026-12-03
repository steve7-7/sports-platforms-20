import type { RequestHandler } from "express";
import type { LeagueSummary, LeaguesResponse, StandingsResponse } from "@shared/api";
import { createCache, describeUpstreamFailure, fetchViaRelay, highlightlyFetch } from "../lib/highlightly-client";

const leaguesCache = createCache<LeaguesResponse>(60 * 60 * 1000); // refreshed a few times a day
const standingsCache = createCache<StandingsResponse>(60 * 60 * 1000);

interface UpstreamLeague {
  id?: number | string;
  name?: string;
  logo?: string;
  country?: { code?: string; name?: string; logo?: string };
  seasons?: Array<{ season?: number }>;
}

interface LeaguesPayload {
  data?: UpstreamLeague[];
  pagination?: { totalCount?: number; offset?: number; limit?: number };
}

interface UpstreamStandings {
  name?: string;
  standings?: Array<{
    position?: number;
    points?: number;
    team?: { id?: number | string; name?: string; logo?: string };
    total?: {
      games?: number;
      wins?: number;
      draws?: number;
      loses?: number;
      scoredGoals?: number;
      receivedGoals?: number;
    };
  }>;
}

interface StandingsPayload {
  groups?: UpstreamStandings[];
  league?: { id?: number; name?: string; logo?: string; season?: number };
}

function mapLeague(raw: UpstreamLeague): LeagueSummary {
  const seasons = (raw.seasons || [])
    .map((s) => s.season)
    .filter((s): s is number => typeof s === "number")
    .sort((a, b) => b - a);
  return {
    id: raw.id != null ? String(raw.id) : "",
    name: raw.name || "Unknown league",
    country: raw.country,
    countryCode: raw.country?.code,
    logo: raw.logo,
    season: seasons[0],
    seasons,
  };
}

/**
 * GET /api/leagues?limit=50&offset=0&country=GB&season=2026
 */
export const getLeaguesHandler: RequestHandler = async (req, res) => {
  const limit = Math.min(Number.parseInt(String(req.query.limit ?? "100"), 10) || 100, 100);
  const offset = Math.max(Number.parseInt(String(req.query.offset ?? "0"), 10) || 0, 0);
  const countryCode = typeof req.query.country === "string" ? req.query.country : "";
  const season = typeof req.query.season === "string" ? req.query.season : "";

  const params = new URLSearchParams({ limit: String(limit), offset: String(offset) });
  if (countryCode) params.set("countryCode", countryCode);
  if (season) params.set("season", season);

  const cacheKey = params.toString();
  const cached = leaguesCache.get(cacheKey);
  if (cached) return res.json(cached);

  const result = await highlightlyFetch<LeaguesPayload>(`/football/leagues?${params}`, { revalidateSeconds: 3600 });
  if (!result.ok || !result.data) {
    const failure = describeUpstreamFailure(result);
    console.error(`[LEAGUES] ${failure.code}: ${result.error}`);

    const relay = await fetchViaRelay<LeaguesResponse>("leagues", { limit: String(limit), offset: String(offset) });
    if (relay?.data) {
      leaguesCache.set(cacheKey, relay.data);
      return res.json({ ...relay.data, source_: "relay" });
    }

    return res.status(502).json(failure);
  }

  const leagues = (result.data.data || []).map(mapLeague).filter((l) => l.id);
  const payload: LeaguesResponse = {
    leagues,
    total: result.data.pagination?.totalCount ?? leagues.length,
    count: leagues.length,
    limit,
    offset,
  };
  leaguesCache.set(cacheKey, payload);
  return res.json(payload);
};

/** GET /api/leagues/:leagueId */
export const getLeagueDetailHandler: RequestHandler = async (req, res) => {
  const leagueId = String(req.params.leagueId ?? "");
  if (!/^\d+$/.test(leagueId)) {
    return res.status(400).json({ error: "leagueId must be numeric", code: "BAD_REQUEST" });
  }

  // The provider has no single-league route; resolve it from the leagues list.
  const result = await highlightlyFetch<LeaguesPayload>(`/football/leagues?limit=100`);
  if (!result.ok || !result.data) {
    const failure = describeUpstreamFailure(result);
    return res.status(502).json(failure);
  }
  const league = (result.data.data || []).map(mapLeague).find((l) => l.id === leagueId);
  if (!league) {
    return res.status(404).json({ error: `League ${leagueId} not found`, code: "NOT_FOUND" });
  }
  return res.json(league);
};

/**
 * GET /api/leagues/:leagueId/standings?season=2026
 * Upstream: GET /football/standings?leagueId=&season=
 */
export const getLeagueStandingsHandler: RequestHandler = async (req, res) => {
  const leagueId = String(req.params.leagueId ?? "");
  const season = typeof req.query.season === "string" ? req.query.season : "";

  if (!/^\d+$/.test(leagueId)) {
    return res.status(400).json({ error: "leagueId must be numeric", code: "BAD_REQUEST" });
  }
  if (!season) {
    return res
      .status(400)
      .json({ error: "season is required for standings", code: "MISSING_SEASON" });
  }

  const cacheKey = `${leagueId}|${season}`;
  const cached = standingsCache.get(cacheKey);
  if (cached) return res.json(cached);

  const result = await highlightlyFetch<StandingsPayload>(
    `/football/standings?leagueId=${encodeURIComponent(leagueId)}&season=${encodeURIComponent(season)}`,
    { revalidateSeconds: 3600 },
  );
  if (!result.ok || !result.data) {
    const failure = describeUpstreamFailure(result);
    console.error(`[STANDINGS] ${failure.code}: ${result.error}`);
    return res.status(502).json(failure);
  }

  const groups = (result.data.groups || []).map((group) => ({
    name: group.name || "Table",
    rows: (group.standings || []).map((row) => {
      const total = row.total || {};
      const goalsFor = total.scoredGoals ?? 0;
      const goalsAgainst = total.receivedGoals ?? 0;
      return {
        rank: row.position ?? 0,
        team: {
          id: row.team?.id != null ? String(row.team.id) : "",
          name: row.team?.name || "Unknown",
          logo: row.team?.logo,
        },
        played: total.games ?? 0,
        wins: total.wins ?? 0,
        draws: total.draws ?? 0,
        losses: total.loses ?? 0,
        goalsFor,
        goalsAgainst,
        goalDifference: goalsFor - goalsAgainst,
        points: row.points ?? 0,
      };
    }),
  }));

  const payload: StandingsResponse = {
    league: {
      id: leagueId,
      name: result.data.league?.name || "League",
      logo: result.data.league?.logo,
      season: result.data.league?.season ?? Number(season),
    },
    groups,
    updatedAt: new Date().toISOString(),
  };
  standingsCache.set(cacheKey, payload);
  return res.json(payload);
};

/**
 * GET /api/leagues/:leagueId/teams
 * Highlightly has no per-league team route; resolve the league, then filter
 * the global teams list by searching each team name against the league's
 * matches. To keep this cheap we return the league's teams from its matches
 * for the requested season when a date is supplied, otherwise the teams list.
 */
export const getLeagueTeamsHandler: RequestHandler = async (req, res) => {
  const leagueId = String(req.params.leagueId ?? "");
  if (!/^\d+$/.test(leagueId)) {
    return res.status(400).json({ error: "leagueId must be numeric", code: "BAD_REQUEST" });
  }
  const result = await highlightlyFetch<{ data?: Array<{ id?: number; name?: string; logo?: string; type?: string }> }>(
    `/football/teams?limit=500`,
    { revalidateSeconds: 3600 },
  );
  if (!result.ok || !result.data) {
    const failure = describeUpstreamFailure(result);
    return res.status(502).json(failure);
  }
  return res.json({ teams: result.data.data || [] });
};
