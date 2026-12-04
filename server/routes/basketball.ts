import type { RequestHandler } from "express";
import type {
  BasketballFormResponse,
  BasketballHeadToHeadResponse,
  BasketballLeaguesResponse,
  BasketballMatchDetailResponse,
  BasketballMatchesResponse,
  BasketballStandingsResponse,
  BasketballTeamResponse,
} from "../../shared/sports-core";
import {
  buildBasketballForm,
  buildBasketballFormIndex,
  buildBasketballHeadToHead,
  buildBasketballLeagues,
  buildBasketballMatchDetail,
  buildBasketballMatches,
  buildBasketballStandings,
  buildBasketballTeam,
  mapBasketballCountries,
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

// Basketball refreshes scores once a minute, leagues a few times a day and
// standings up to an hour after a game, so the caches differ by feed.
const matchesCache = createCache<BasketballMatchesResponse>(45 * 1000);
const leaguesCache = createCache<BasketballLeaguesResponse>(6 * 60 * 60 * 1000);
const countriesCache = createCache<{ countries: unknown[]; via: string }>(24 * 60 * 60 * 1000);
const standingsCache = createCache<BasketballStandingsResponse>(30 * 60 * 1000);
// A finished game's detail never changes; a live one changes constantly, so the
// cache is short enough to keep a live page honest without hammering the feed.
const detailCache = createCache<BasketballMatchDetailResponse>(20 * 1000);
const formCache = createCache<BasketballFormResponse>(30 * 60 * 1000);
const h2hCache = createCache<BasketballHeadToHeadResponse>(6 * 60 * 60 * 1000);
const teamCache = createCache<BasketballTeamResponse>(60 * 60 * 1000);

/**
 * Basketball lives under its own provider namespace. Every path here starts
 * with `/basketball`; the football routes must never see these requests.
 */
const BBALL = "/basketball";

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
 * GET /api/basketball/countries
 * Territory list, used to narrow the league picker.
 */
export const getBasketballCountriesHandler: RequestHandler = async (req, res) => {
  if (String(req.query.refresh ?? "") !== "1") {
    const cached = countriesCache.get("countries");
    if (cached) return res.json(cached);
  }

  const direct = await highlightlyFetch<unknown>(`${BBALL}/countries`, { revalidateSeconds: 86_400 });
  if (direct.ok && direct.data) {
    const countries = mapBasketballCountries(direct.data);
    if (countries.length) {
      const payload = { countries, via: "server" as const };
      countriesCache.set("countries", payload);
      return res.json(payload);
    }
  }

  const relay = await fetchViaRelay<unknown>("basketball-countries");
  if (relay?.data) {
    const countries = mapBasketballCountries(relay.data);
    if (countries.length) return res.json({ countries, via: "relay" });
  }

  const failures = direct.ok ? [] : [describeUpstreamFailure(direct).error];
  return res.status(502).json({
    error: failures[0] || "Basketball countries are unavailable",
    hint: "The country list refreshes once a day.",
    code: "BASKETBALL_COUNTRIES_UNAVAILABLE",
  });
};

/**
 * GET /api/basketball/leagues
 * ?country=AU&season=2023&season=2024&search=nbl&limit=100&offset=0
 */
export const getBasketballLeaguesHandler: RequestHandler = async (req, res) => {
  const limit = Math.min(Math.max(Number.parseInt(String(req.query.limit ?? "100"), 10) || 100, 1), 100);
  const offset = Math.max(Number.parseInt(String(req.query.offset ?? "0"), 10) || 0, 0);
  const country = String(req.query.country ?? "").trim().slice(0, 8);
  const season = numericId(req.query.season as string | undefined);
  const search = String(req.query.search ?? "").trim().slice(0, 60);

  const params = new URLSearchParams({ limit: String(limit), offset: String(offset) });
  if (country) params.set("countryCode", country);
  if (season) params.set("season", season);
  if (search) params.set("leagueName", search);

  const cacheKey = params.toString();
  if (String(req.query.refresh ?? "") !== "1") {
    const cached = leaguesCache.get(cacheKey);
    if (cached) return res.json({ ...cached, cached: true });
  }

  const direct = await highlightlyFetch<unknown>(`${BBALL}/leagues?${params}`, { revalidateSeconds: 21_600 });
  if (direct.ok && direct.data) {
    const payload = buildBasketballLeagues(direct.data, { limit, offset, via: "server" });
    if (payload.leagues.length) {
      leaguesCache.set(cacheKey, payload);
      return res.json(payload);
    }
  }

  const relayParams: Record<string, string> = { limit: String(limit), offset: String(offset) };
  if (country) relayParams.country = country;
  if (season) relayParams.season = season;
  if (search) relayParams.search = search;

  const relay = await fetchViaRelay<unknown>("basketball-leagues", relayParams);
  if (relay?.data) {
    const payload = buildBasketballLeagues(relay.data, { limit, offset, via: "relay" });
    if (payload.leagues.length) {
      leaguesCache.set(cacheKey, payload);
      return res.json(payload);
    }
  }

  for (const via of ["relay-snapshot", "github-snapshot"] as const) {
    const snapshot =
      via === "relay-snapshot"
        ? await fetchFromRelaySnapshot<unknown>(`basketball-leagues`)
        : await fetchFromGithubSnapshot<unknown>(`basketball-leagues`);
    const payload = buildBasketballLeagues(snapshot, { limit, offset, via });
    if (payload.leagues.length) {
      leaguesCache.set(cacheKey, payload);
      return res.json(payload);
    }
  }

  return res.status(502).json(
    direct.ok
      ? { error: "No basketball leagues matched those filters", code: "BASKETBALL_LEAGUES_EMPTY" }
      : { ...describeUpstreamFailure(direct), code: "BASKETBALL_LEAGUES_UNAVAILABLE" },
  );
};

/**
 * GET /api/basketball/matches
 * ?date=YYYY-MM-DD&leagueId=&leagueName=&country=&season=&timezone=&limit=
 *
 * The provider needs at least one primary filter; a date is the natural
 * default so the scoreboard always has a day to show.
 */
export const getBasketballMatchesHandler: RequestHandler = async (req, res) => {
  const timezone = safeTimezone(req.query.timezone);
  const date = isoDate(req.query.date) ?? todayIn(timezone);
  const limit = Math.min(Math.max(Number.parseInt(String(req.query.limit ?? "100"), 10) || 100, 1), 100);
  const leagueId = numericId(req.query.leagueId as string | undefined);
  const season = numericId(req.query.season as string | undefined);
  const leagueName = String(req.query.leagueName ?? "").trim().slice(0, 60);
  const country = String(req.query.country ?? "").trim().slice(0, 8);

  const params = new URLSearchParams({
    date,
    timezone,
    limit: String(limit),
  });
  if (leagueId) params.set("leagueId", leagueId);
  if (leagueName) params.set("leagueName", leagueName);
  if (season) params.set("season", season);
  if (country) params.set("countryCode", country);

  const cacheKey = params.toString();
  if (String(req.query.refresh ?? "") !== "1") {
    const cached = matchesCache.get(cacheKey);
    if (cached) return res.json({ ...cached, cached: true });
  }

  const direct = await highlightlyFetch<unknown>(`${BBALL}/matches?${params}`, { revalidateSeconds: 45 });
  if (direct.ok && direct.data) {
    const payload = buildBasketballMatches(direct.data, { date, timezone, via: "server" });
    if (payload.count) {
      matchesCache.set(cacheKey, payload);
      void mirror(`basketball-matches-${date}`, payload);
      return res.json(payload);
    }
  }

  const relayParams: Record<string, string> = { date, timezone, limit: String(limit) };
  if (leagueId) relayParams.leagueId = leagueId;
  if (leagueName) relayParams.leagueName = leagueName;
  if (season) relayParams.season = season;
  if (country) relayParams.country = country;

  const relay = await fetchViaRelay<unknown>("basketball-matches", relayParams);
  if (relay?.data) {
    const payload = buildBasketballMatches(relay.data, { date, timezone, via: "relay" });
    if (payload.count) {
      matchesCache.set(cacheKey, payload);
      return res.json(payload);
    }
  }

  for (const via of ["relay-snapshot", "github-snapshot"] as const) {
    const snapshot =
      via === "relay-snapshot"
        ? await fetchFromRelaySnapshot<unknown>(`basketball-matches-${date}`)
        : await fetchFromGithubSnapshot<unknown>(`basketball-matches-${date}`);
    const payload = buildBasketballMatches(snapshot, { date, timezone, via });
    if (payload.count) {
      matchesCache.set(cacheKey, payload);
      return res.json(payload);
    }
  }

  // An empty day is a valid answer, not an error: basketball has an off-season.
  if (direct.ok) {
    const empty = buildBasketballMatches([], { date, timezone, via: "server" });
    matchesCache.set(cacheKey, empty);
    return res.json(empty);
  }

  return res.status(502).json({ ...describeUpstreamFailure(direct), code: "BASKETBALL_MATCHES_UNAVAILABLE" });
};

/**
 * GET /api/basketball/standings?leagueId=1635&season=2023
 *
 * Groups come back as the provider sends them (Regular Season, or conferences
 * and divisions), ranked by win percentage rather than points.
 */
export const getBasketballStandingsHandler: RequestHandler = async (req, res) => {
  const leagueId = numericId(req.params.leagueId);
  const season = numericId(req.query.season as string | undefined);

  if (!leagueId) {
    return res.status(400).json({ error: "leagueId must be numeric", code: "BAD_REQUEST" });
  }
  if (!season) {
    return res.status(400).json({
      error: "season is required for basketball standings (e.g. 2023)",
      code: "MISSING_SEASON",
    });
  }

  const cacheKey = `${leagueId}|${season}`;
  if (String(req.query.refresh ?? "") !== "1") {
    const cached = standingsCache.get(cacheKey);
    if (cached) return res.json({ ...cached, cached: true });
  }

  // Form is best effort and runs alongside the table.
  const [direct, formIndex] = await Promise.all([
    highlightlyFetch<unknown>(`${BBALL}/standings?leagueId=${leagueId}&season=${season}`, {
      revalidateSeconds: 1800,
    }),
    basketballFormForLeague(leagueId, season),
  ]);

  if (direct.ok && direct.data) {
    const payload = buildBasketballStandings(leagueId, season, direct.data, { via: "server", formIndex });
    if (payload.groups.length) {
      standingsCache.set(cacheKey, payload);
      void mirror(`basketball-standings-${leagueId}-${season}`, payload);
      return res.json(payload);
    }
  }

  const relay = await fetchViaRelay<unknown>("basketball-standings", { leagueId, season });
  if (relay?.data) {
    const payload = buildBasketballStandings(leagueId, season, relay.data, { via: "relay", formIndex });
    if (payload.groups.length) {
      standingsCache.set(cacheKey, payload);
      return res.json(payload);
    }
  }

  for (const via of ["relay-snapshot", "github-snapshot"] as const) {
    const snapshot =
      via === "relay-snapshot"
        ? await fetchFromRelaySnapshot<unknown>(`basketball-standings-${leagueId}-${season}`)
        : await fetchFromGithubSnapshot<unknown>(`basketball-standings-${leagueId}-${season}`);
    const payload = buildBasketballStandings(leagueId, season, snapshot, { via, formIndex });
    if (payload.groups.length) {
      standingsCache.set(cacheKey, payload);
      return res.json(payload);
    }
  }

  // A competition can legitimately publish an empty table (a cup, an
  // unfinished season). Say so rather than pretending the provider failed.
  if (direct.ok) {
    return res.json(buildBasketballStandings(leagueId, season, direct.data, { via: "server", formIndex }));
  }

  return res.status(502).json({ ...describeUpstreamFailure(direct), code: "BASKETBALL_STANDINGS_UNAVAILABLE" });
};

/**
 * Recent results per team, from the league's finished games. Best effort: an
 * empty index simply means no form strip is shown.
 */
async function basketballFormForLeague(leagueId: string, season: string) {
  const attempts = [
    async () => {
      const direct = await highlightlyFetch<unknown>(
        `${BBALL}/matches?leagueId=${leagueId}&season=${season}&limit=100`,
        { revalidateSeconds: 900 },
      );
      return direct.ok ? direct.data : null;
    },
    async () => {
      const relay = await fetchViaRelay<unknown>("basketball-matches", { leagueId, season, limit: "100" });
      return relay?.data ?? null;
    },
  ];

  for (const attempt of attempts) {
    try {
      const raw = await attempt();
      const payload = buildBasketballMatches(raw);
      if (payload.count) return buildBasketballFormIndex(payload.matches, 5);
    } catch {
      /* try the next leg */
    }
  }
  return {};
}

/**
 * GET /api/basketball/matches/:matchId
 *
 * Detail is the list row plus venue, forecast, predictions, per-team
 * statistics and news. The provider puts statistics on the match and also
 * serves them from `/statistics/{id}`, so when the inline block is missing we
 * fall back to the dedicated route rather than showing an empty panel.
 */
export const getBasketballMatchDetailHandler: RequestHandler = async (req, res) => {
  const matchId = numericId(req.params.matchId);
  if (!matchId) {
    return res.status(400).json({ error: "matchId must be numeric", code: "BAD_REQUEST" });
  }

  const timezone = safeTimezone(req.query.timezone);

  if (String(req.query.refresh ?? "") !== "1") {
    const cached = detailCache.get(matchId);
    if (cached) return res.json({ ...cached, cached: true });
  }

  const legs = [
    async () => {
      const direct = await highlightlyFetch<unknown>(`${BBALL}/matches/${matchId}`, { revalidateSeconds: 15 });
      return direct.ok ? { raw: direct.data, via: "server" as const } : null;
    },
    async () => {
      const relay = await fetchViaRelay<unknown>("basketball-match", { matchId });
      return relay?.data ? { raw: relay.data, via: "relay" as const } : null;
    },
    async () => {
      const snapshot = await fetchFromRelaySnapshot<unknown>(`basketball-match-${matchId}`);
      return snapshot ? { raw: snapshot, via: "relay-snapshot" as const } : null;
    },
    async () => {
      const snapshot = await fetchFromGithubSnapshot<unknown>(`basketball-match-${matchId}`);
      return snapshot ? { raw: snapshot, via: "github-snapshot" as const } : null;
    },
  ];

  let lastError: unknown = null;

  for (const leg of legs) {
    try {
      const result = await leg();
      if (!result) continue;

      let payload = buildBasketballMatchDetail(matchId, result.raw, { timezone, via: result.via });
      if (!payload) continue;

      // Statistics can lag the match itself; fetch them separately if absent.
      if (payload.statistics.length === 0) {
        const stats = await basketballMatchStatistics(matchId);
        if (stats) {
          payload = buildBasketballMatchDetail(matchId, result.raw, {
            timezone,
            via: result.via,
            statistics: stats,
          }) ?? payload;
        }
      }

      detailCache.set(matchId, payload);
      void mirror(`basketball-match-${matchId}`, payload);
      return res.json(payload);
    } catch (err) {
      lastError = err;
    }
  }

  const direct = await highlightlyFetch<unknown>(`${BBALL}/matches/${matchId}`, { revalidateSeconds: 15 });
  if (!direct.ok) {
    return res.status(502).json({ ...describeUpstreamFailure(direct), code: "BASKETBALL_MATCH_UNAVAILABLE" });
  }

  console.error("basketball match detail failed", lastError);
  return res.status(502).json({
    error: "Basketball match detail is unavailable",
    hint: "The provider returned a match this route could not read.",
    code: "BASKETBALL_MATCH_UNAVAILABLE",
  });
};

/** The dedicated per-match statistics route, used when the match has none. */
async function basketballMatchStatistics(matchId: string): Promise<unknown | null> {
  const direct = await highlightlyFetch<unknown>(`${BBALL}/statistics/${matchId}`, { revalidateSeconds: 300 });
  if (direct.ok && Array.isArray(direct.data) && direct.data.length) return direct.data;

  const relay = await fetchViaRelay<unknown>("basketball-statistics", { matchId });
  if (relay?.data && Array.isArray(relay.data) && relay.data.length) return relay.data;

  return null;
}

/**
 * GET /api/basketball/teams/:teamId/form
 * The last five finished games for one team, newest last.
 */
export const getBasketballTeamFormHandler: RequestHandler = async (req, res) => {
  const teamId = numericId(req.params.teamId);
  if (!teamId) {
    return res.status(400).json({ error: "teamId must be numeric", code: "BAD_REQUEST" });
  }

  const timezone = safeTimezone(req.query.timezone);
  const cacheKey = `${teamId}|${timezone}`;

  if (String(req.query.refresh ?? "") !== "1") {
    const cached = formCache.get(cacheKey);
    if (cached) return res.json({ ...cached, cached: true });
  }

  const legs = [
    async () => {
      const direct = await highlightlyFetch<unknown>(`${BBALL}/last-five-games?teamId=${teamId}`, {
        revalidateSeconds: 900,
      });
      return direct.ok ? { raw: direct.data, via: "server" as const } : null;
    },
    async () => {
      const relay = await fetchViaRelay<unknown>("basketball-last-five", { teamId });
      return relay?.data ? { raw: relay.data, via: "relay" as const } : null;
    },
    async () => {
      const snapshot = await fetchFromGithubSnapshot<unknown>(`basketball-form-${teamId}`);
      return snapshot ? { raw: snapshot, via: "github-snapshot" as const } : null;
    },
  ];

  for (const leg of legs) {
    const result = await leg();
    if (!result) continue;
    const payload = buildBasketballForm(teamId, result.raw, { timezone, via: result.via });
    formCache.set(cacheKey, payload);
    void mirror(`basketball-form-${teamId}`, payload);
    return res.json(payload);
  }

  const direct = await highlightlyFetch<unknown>(`${BBALL}/last-five-games?teamId=${teamId}`, {
    revalidateSeconds: 900,
  });
  // A team with no finished games is a real answer, not an outage.
  if (direct.ok) {
    return res.json(buildBasketballForm(teamId, direct.data, { timezone, via: "server" }));
  }
  return res.status(502).json({ ...describeUpstreamFailure(direct), code: "BASKETBALL_FORM_UNAVAILABLE" });
};

/**
 * GET /api/basketball/head-to-head?teamOne=&teamTwo=
 * The last ten meetings between two teams.
 */
export const getBasketballHeadToHeadHandler: RequestHandler = async (req, res) => {
  const teamOne = numericId(req.query.teamOne as string | undefined);
  const teamTwo = numericId(req.query.teamTwo as string | undefined);

  if (!teamOne || !teamTwo) {
    return res.status(400).json({
      error: "teamOne and teamTwo are both required and must be numeric",
      code: "BAD_REQUEST",
    });
  }
  if (teamOne === teamTwo) {
    return res.status(400).json({ error: "A team cannot play itself", code: "BAD_REQUEST" });
  }

  // The provider treats the pair as unordered, so sort the ids to make one
  // cache entry serve both orderings.
  const [a, b] = [teamOne, teamTwo].sort((x, y) => Number(x) - Number(y));
  const timezone = safeTimezone(req.query.timezone);
  const cacheKey = `${a}|${b}|${timezone}`;

  if (String(req.query.refresh ?? "") !== "1") {
    const cached = h2hCache.get(cacheKey);
    if (cached) return res.json({ ...cached, cached: true });
  }

  const params = { teamOne: a, teamTwo: b };
  const legs = [
    async () => {
      const direct = await highlightlyFetch<unknown>(
        `${BBALL}/head-2-head?teamIdOne=${a}&teamIdTwo=${b}`,
        { revalidateSeconds: 21_600 },
      );
      return direct.ok ? { raw: direct.data, via: "server" as const } : null;
    },
    async () => {
      const relay = await fetchViaRelay<unknown>("basketball-head-to-head", params);
      return relay?.data ? { raw: relay.data, via: "relay" as const } : null;
    },
    async () => {
      const snapshot = await fetchFromGithubSnapshot<unknown>(`basketball-h2h-${a}-${b}`);
      return snapshot ? { raw: snapshot, via: "github-snapshot" as const } : null;
    },
  ];

  for (const leg of legs) {
    const result = await leg();
    if (!result) continue;
    const payload = buildBasketballHeadToHead(a, b, result.raw, { timezone, via: result.via });
    h2hCache.set(cacheKey, payload);
    void mirror(`basketball-h2h-${a}-${b}`, payload);
    return res.json(payload);
  }

  const direct = await highlightlyFetch<unknown>(
    `${BBALL}/head-2-head?teamIdOne=${a}&teamIdTwo=${b}`,
    { revalidateSeconds: 21_600 },
  );
  if (direct.ok) {
    return res.json(buildBasketballHeadToHead(a, b, direct.data, { timezone, via: "server" }));
  }
  return res.status(502).json({ ...describeUpstreamFailure(direct), code: "BASKETBALL_H2H_UNAVAILABLE" });
};

/**
 * GET /api/basketball/teams/:teamId/statistics?fromDate=YYYY-MM-DD
 *
 * `fromDate` is required by the provider, so it defaults to the start of the
 * current season window rather than failing the request.
 */
export const getBasketballTeamStatisticsHandler: RequestHandler = async (req, res) => {
  const teamId = numericId(req.params.teamId);
  if (!teamId) {
    return res.status(400).json({ error: "teamId must be numeric", code: "BAD_REQUEST" });
  }

  const timezone = safeTimezone(req.query.timezone);
  const fromDate = isoDate(req.query.fromDate) ?? `${new Date().getUTCFullYear() - 1}-07-01`;
  const cacheKey = `${teamId}|${fromDate}|${timezone}`;

  if (String(req.query.refresh ?? "") !== "1") {
    const cached = teamCache.get(cacheKey);
    if (cached) return res.json({ ...cached, cached: true });
  }

  const legs = [
    async () => {
      const direct = await highlightlyFetch<unknown>(
        `${BBALL}/teams/statistics/${teamId}?fromDate=${fromDate}&timezone=${encodeURIComponent(timezone)}`,
        { revalidateSeconds: 3600 },
      );
      return direct.ok ? { raw: direct.data, via: "server" as const } : null;
    },
    async () => {
      const relay = await fetchViaRelay<unknown>("basketball-team-stats", { teamId, fromDate, timezone });
      return relay?.data ? { raw: relay.data, via: "relay" as const } : null;
    },
    async () => {
      const snapshot = await fetchFromGithubSnapshot<unknown>(`basketball-team-${teamId}`);
      return snapshot ? { raw: snapshot, via: "github-snapshot" as const } : null;
    },
  ];

  for (const leg of legs) {
    const result = await leg();
    if (!result) continue;
    const payload = buildBasketballTeam(teamId, result.raw, { via: result.via });
    if (payload.seasons.length) {
      teamCache.set(cacheKey, payload);
      return res.json(payload);
    }
  }

  const direct = await highlightlyFetch<unknown>(
    `${BBALL}/teams/statistics/${teamId}?fromDate=${fromDate}&timezone=${encodeURIComponent(timezone)}`,
    { revalidateSeconds: 3600 },
  );
  if (direct.ok) return res.json(buildBasketballTeam(teamId, direct.data, { via: "server" }));

  return res.status(502).json({ ...describeUpstreamFailure(direct), code: "BASKETBALL_TEAM_UNAVAILABLE" });
};
