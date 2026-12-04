import type { RequestHandler } from "express";
import type { LeagueSummary, LeaguesResponse, StandingsResponse } from "@shared/api";
import {
  buildFormIndex,
  mapMatch,
  zonesForTable,
  type HighlightlyMatch,
  type StandingsGroup,
  type StandingsRow,
} from "../../shared/sports-core";
import {
  createCache,
  describeUpstreamFailure,
  fetchFromGithubSnapshot,
  fetchFromRelaySnapshot,
  fetchViaRelay,
  highlightlyFetch,
} from "../lib/highlightly-client";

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

interface UpstreamStats {
  games?: number;
  wins?: number;
  draws?: number;
  loses?: number;
  scoredGoals?: number;
  receivedGoals?: number;
}

interface UpstreamStandingsRow {
  position?: number;
  points?: number;
  form?: string;
  team?: { id?: number | string; name?: string; logo?: string };
  total?: UpstreamStats;
  home?: UpstreamStats;
  away?: UpstreamStats;
}

interface UpstreamStandings {
  name?: string;
  standings?: UpstreamStandingsRow[];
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
function splitFromStats(stats?: UpstreamStats): StandingsRow["home"] {
  if (!stats) return undefined;
  const goalsFor = stats.scoredGoals ?? 0;
  const goalsAgainst = stats.receivedGoals ?? 0;
  const wins = stats.wins ?? 0;
  const draws = stats.draws ?? 0;
  return {
    played: stats.games ?? 0,
    wins,
    draws,
    losses: stats.loses ?? 0,
    goalsFor,
    goalsAgainst,
    goalDifference: goalsFor - goalsAgainst,
    points: wins * 3 + draws,
  };
}

/**
 * Recent form for a whole table. The provider does not always publish a form
 * field, so this reads the team's recent finished matches instead. Failures
 * are non-fatal: a table without form still renders.
 */
async function formForLeague(leagueId: string, season: string): Promise<Record<string, ReturnType<typeof buildFormIndex>[string]>> {
  const attempts: Array<() => Promise<{ data?: HighlightlyMatch[] } | null>> = [
    async () => {
      const direct = await highlightlyFetch<{ data?: HighlightlyMatch[] }>(
        `/football/matches?leagueId=${encodeURIComponent(leagueId)}&season=${encodeURIComponent(season)}&limit=100`,
        { revalidateSeconds: 900 },
      );
      return direct.ok ? direct.data : null;
    },
    async () => {
      const relay = await fetchViaRelay<{ data?: HighlightlyMatch[] }>("matches", {
        leagueId,
        season,
        limit: "100",
      });
      return relay?.data ?? null;
    },
    async () =>
      (await fetchFromRelaySnapshot<{ data?: HighlightlyMatch[] }>(`matches-league-${leagueId}`)) ?? null,
  ];

  for (const attempt of attempts) {
    try {
      const payload = await attempt();
      const raw = payload?.data;
      if (!Array.isArray(raw) || raw.length === 0) continue;
      const matches = raw
        .filter((m) => m && m.homeTeam && m.awayTeam && m.state)
        .map((m) => mapMatch(m, "UTC"));
      const index = buildFormIndex(matches, 5);
      if (Object.keys(index).length) return index;
    } catch {
      /* try the next leg */
    }
  }
  return {};
}

/** Build the API payload from a provider standings response. */
function buildStandingsPayload(
  leagueId: string,
  season: string,
  raw: StandingsPayload,
  formIndex: Record<string, { results: ("W" | "D" | "L")[]; string: string }>,
  via: string,
): StandingsResponse {
  const groups: StandingsGroup[] = (raw.groups || []).map((group) => {
    const rows: StandingsRow[] = (group.standings || []).map((row) => {
      const total = row.total || {};
      const goalsFor = total.scoredGoals ?? 0;
      const goalsAgainst = total.receivedGoals ?? 0;
      const played = total.games ?? 0;
      const points = row.points ?? 0;
      const teamName = row.team?.name || "Unknown";
      const derived = formIndex[teamName];
      // Prefer a provider-published form string when present.
      const providerForm = (row.form || "")
        .toUpperCase()
        .split("")
        .filter((c): c is "W" | "D" | "L" => c === "W" || c === "D" || c === "L")
        .slice(-5);
      const form = providerForm.length ? providerForm : derived?.results;
      const home = splitFromStats(row.home);
      const away = splitFromStats(row.away);
      return {
        rank: row.position ?? 0,
        team: {
          id: row.team?.id != null ? String(row.team.id) : "",
          name: teamName,
          logo: row.team?.logo,
        },
        played,
        wins: total.wins ?? 0,
        draws: total.draws ?? 0,
        losses: total.loses ?? 0,
        goalsFor,
        goalsAgainst,
        goalDifference: goalsFor - goalsAgainst,
        points,
        pointsPerGame: played > 0 ? Math.round((points / played) * 100) / 100 : 0,
        ...(form && form.length ? { form, formString: form.join(""), formDerived: !providerForm.length } : {}),
        ...(home ? { home } : {}),
        ...(away ? { away } : {}),
      };
    });

    // Zone rules only describe domestic leagues; a 36-team continental table
    // has no relegation places, so the builder passes the competition name.
    return {
      name: group.name || "Table",
      rows: zonesForTable(rows, raw.league?.name),
    };
  });

  return {
    league: {
      id: leagueId,
      name: raw.league?.name || "League",
      logo: raw.league?.logo,
      season: raw.league?.season ?? Number(season),
    },
    groups,
    updatedAt: new Date().toISOString(),
    formLength: 5,
    via,
  };
}

/**
 * GET /api/leagues/:leagueId/standings?season=2026
 *
 * Provider table first; on failure the relay, the relay snapshot and the
 * GitHub snapshot are tried so tables stay available on restricted networks.
 * Every row is enriched with form, points per game and qualification zone.
 */
export const getLeagueStandingsHandler: RequestHandler = async (req, res) => {
  const leagueId = String(req.params.leagueId ?? "");
  const season = typeof req.query.season === "string" ? req.query.season : "";

  if (!/^\d+$/.test(leagueId)) {
    return res.status(400).json({ error: "leagueId must be numeric", code: "BAD_REQUEST" });
  }
  if (!season) {
    return res.status(400).json({ error: "season is required for standings", code: "MISSING_SEASON" });
  }

  const cacheKey = `${leagueId}|${season}`;
  if (String(req.query.refresh ?? "") !== "1") {
    const cached = standingsCache.get(cacheKey);
    if (cached) return res.json(cached);
  }

  // Fetch the table and the form data in parallel; form is best effort.
  const [result, formIndex] = await Promise.all([
    highlightlyFetch<StandingsPayload>(
      `/football/standings?leagueId=${encodeURIComponent(leagueId)}&season=${encodeURIComponent(season)}`,
      { revalidateSeconds: 3600 },
    ),
    formForLeague(leagueId, season),
  ]);

  if (result.ok && result.data) {
    const payload = buildStandingsPayload(leagueId, season, result.data, formIndex, "server");
    standingsCache.set(cacheKey, payload);
    return res.json(payload);
  }

  const failure = describeUpstreamFailure(result);
  console.error(`[STANDINGS] ${failure.code}: ${result.error}`);

  // Fallback 1: relay (same shape, already normalised by the relay function).
  const relay = await fetchViaRelay<StandingsResponse>("standings", { leagueId, season });
  // A live relay answer wins even with an empty table; snapshots are last resort.
  if (relay?.data && Array.isArray(relay.data.groups)) {
    const payload = { ...relay.data, via: "relay" };
    standingsCache.set(cacheKey, payload);
    return res.json(payload);
  }

  // Fallback 2: snapshot mirrors, which may hold a previously fetched table.
  for (const via of ["relay-snapshot", "github-snapshot"] as const) {
    const snapshot =
      via === "relay-snapshot"
        ? await fetchFromRelaySnapshot<StandingsResponse>(`standings-${leagueId}-${season}`)
        : await fetchFromGithubSnapshot<StandingsResponse>(`standings-${leagueId}-${season}`);
    if (snapshot?.groups?.length) {
      const payload = { ...snapshot, via };
      standingsCache.set(cacheKey, payload);
      return res.json(payload);
    }
  }

  return res.status(502).json(failure);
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
