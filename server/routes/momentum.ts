import type { RequestHandler } from "express";
import type { MatchEvent, MomentumResponse, RecentResult } from "../../shared/sports-core";
import {
  buildMatchStatistics,
  buildMomentum,
  extractStatisticsSides,
  parseRecentResults,
} from "../../shared/sports-core";
import {
  createCache,
  fetchFromGithubSnapshot,
  fetchFromRelaySnapshot,
  fetchViaRelay,
  highlightlyFetch,
  publishToGithubSnapshot,
} from "../lib/highlightly-client";

// Form and head-to-head change at most a few times a week; momentum itself is
// recomputed from whatever is cached, so a longer TTL is safe here.
const momentumCache = createCache<MomentumResponse>(3 * 60 * 1000);
const formCache = createCache<RecentResult[]>(30 * 60 * 1000);
const h2hCache = createCache<RecentResult[]>(30 * 60 * 1000);

function numericId(id: string | string[] | undefined): string | null {
  const value = String(id ?? "");
  return /^\d+$/.test(value) ? value : null;
}

async function mirror(name: string, payload: unknown) {
  try {
    await publishToGithubSnapshot(name, payload);
  } catch {
    /* best effort */
  }
}

/**
 * Resolve the two teams in a fixture. Momentum needs provider team ids for
 * `last-five-games`, and the statistics feed is the one endpoint that reliably
 * carries `team.id` for both sides.
 */
async function resolveTeams(matchId: string): Promise<{
  homeTeam?: string;
  awayTeam?: string;
  homeTeamId?: string;
  awayTeamId?: string;
}> {
  const fromSides = (sides: ReturnType<typeof extractStatisticsSides>) =>
    sides.length
      ? {
          homeTeam: sides[0]?.team?.name,
          awayTeam: sides[1]?.team?.name,
          homeTeamId: sides[0]?.team?.id != null ? String(sides[0].team.id) : undefined,
          awayTeamId: sides[1]?.team?.id != null ? String(sides[1].team.id) : undefined,
        }
      : null;

  // Live first: while the key is answering, momentum must be built from the
  // current team identities, not from whatever the last capture recorded.
  const direct = await highlightlyFetch<unknown>(`/football/statistics/${matchId}`, {
    revalidateSeconds: 300,
  });
  if (direct.ok) {
    const live = fromSides(extractStatisticsSides(direct.data));
    if (live) return live;
  }

  // Provider unreachable or rate limited: the snapshot is the last resort.
  for (const via of ["relay-snapshot", "github-snapshot"] as const) {
    const snapshot =
      via === "relay-snapshot"
        ? await fetchFromRelaySnapshot<unknown>(`statistics-${matchId}`)
        : await fetchFromGithubSnapshot<unknown>(`statistics-${matchId}`);
    const resolved = fromSides(extractStatisticsSides(snapshot));
    if (resolved) return resolved;
  }

  return {};
}

async function loadRecent(teamId: string): Promise<RecentResult[]> {
  const cached = formCache.get(teamId);
  if (cached) return cached;

  const direct = await highlightlyFetch<unknown>(`/football/last-five-games?teamId=${teamId}`, {
    revalidateSeconds: 900,
  });
  if (direct.ok) {
    // A working provider decides, even when it reports no recent games.
    const parsed = parseRecentResults(direct.data);
    if (parsed.length) {
      formCache.set(teamId, parsed);
      void mirror(`last-five-${teamId}`, direct.data);
    }
    return parsed;
  }

  const relay = await fetchViaRelay<unknown>("last-five-games", { teamId });
  if (relay?.data) {
    const parsed = parseRecentResults(relay.data);
    if (parsed.length) formCache.set(teamId, parsed);
    return parsed;
  }

  for (const via of ["relay-snapshot", "github-snapshot"] as const) {
    const snapshot =
      via === "relay-snapshot"
        ? await fetchFromRelaySnapshot<unknown>(`last-five-${teamId}`)
        : await fetchFromGithubSnapshot<unknown>(`last-five-${teamId}`);
    const parsed = parseRecentResults(snapshot);
    if (parsed.length) {
      formCache.set(teamId, parsed);
      return parsed;
    }
  }
  return [];
}

async function loadHeadToHead(homeId: string, awayId: string): Promise<RecentResult[]> {
  const key = `${homeId}-${awayId}`;
  const cached = h2hCache.get(key);
  if (cached) return cached;

  const direct = await highlightlyFetch<unknown>(
    `/football/head-2-head?teamIdOne=${homeId}&teamIdTwo=${awayId}`,
    { revalidateSeconds: 900 },
  );
  if (direct.ok) {
    const parsed = parseRecentResults(direct.data);
    if (parsed.length) {
      h2hCache.set(key, parsed);
      void mirror(`h2h-${key}`, direct.data);
    }
    return parsed;
  }

  const relay = await fetchViaRelay<unknown>("head-2-head", { teamIdOne: homeId, teamIdTwo: awayId });
  if (relay?.data) {
    const parsed = parseRecentResults(relay.data);
    if (parsed.length) h2hCache.set(key, parsed);
    return parsed;
  }

  for (const via of ["relay-snapshot", "github-snapshot"] as const) {
    const snapshot =
      via === "relay-snapshot"
        ? await fetchFromRelaySnapshot<unknown>(`h2h-${key}`)
        : await fetchFromGithubSnapshot<unknown>(`h2h-${key}`);
    const parsed = parseRecentResults(snapshot);
    if (parsed.length) {
      h2hCache.set(key, parsed);
      return parsed;
    }
  }
  return [];
}

/** Live statistics rows, falling back to the statistics chain's snapshots. */
async function loadStatRows(matchId: string) {
  const direct = await highlightlyFetch<unknown>(`/football/statistics/${matchId}`, {
    revalidateSeconds: 300,
  });
  if (direct.ok) {
    // The provider answered; an empty statistics set is its answer, not a
    // reason to substitute an older capture.
    const rows = buildMatchStatistics(matchId, direct.data, { via: "provider" })?.rows ?? [];
    if (rows.length) void mirror(`statistics-${matchId}`, direct.data);
    return rows;
  }
  const snapshot =
    (await fetchFromRelaySnapshot<unknown>(`statistics-${matchId}`)) ||
    (await fetchFromGithubSnapshot<unknown>(`statistics-${matchId}`));
  return buildMatchStatistics(matchId, snapshot, { via: "snapshot" })?.rows;
}

/** Live events, reusing the event feed's snapshots. */
async function loadEvents(matchId: string): Promise<MatchEvent[]> {
  for (const via of ["relay-snapshot", "github-snapshot"] as const) {
    const snapshot =
      via === "relay-snapshot"
        ? await fetchFromRelaySnapshot<unknown>(`events-${matchId}`)
        : await fetchFromGithubSnapshot<unknown>(`events-${matchId}`);
    if (!snapshot) continue;
    const obj = snapshot as { events?: MatchEvent[] } | MatchEvent[];
    if (Array.isArray(obj)) return obj;
    if (Array.isArray(obj.events)) return obj.events;
  }
  return [];
}

/**
 * GET /api/matches/:matchId/momentum
 *
 * Derived momentum for both teams from recent form, head-to-head, live
 * statistics and live events. Highlightly has no momentum endpoint, so this
 * computes one and returns every factor behind the number.
 */
export const getMatchMomentumHandler: RequestHandler = async (req, res) => {
  const matchId = numericId(req.params.matchId);
  if (!matchId) {
    return res.status(400).json({
      error: "matchId must be numeric (Highlightly match id, e.g. 1405583017)",
      code: "BAD_REQUEST",
    });
  }

  if (String(req.query.refresh ?? "") !== "1") {
    const cached = momentumCache.get(matchId);
    if (cached) return res.json({ ...cached, cached: true });
  }

  const teams = await resolveTeams(matchId);
  if (!teams.homeTeam || !teams.awayTeam) {
    return res.status(502).json({
      error: `Could not resolve the teams for match ${matchId}`,
      hint: "Momentum needs both team identities; the statistics feed supplies them.",
      code: "MOMENTUM_UNAVAILABLE",
    });
  }

  const [homeRecent, awayRecent, headToHead, statistics, events] = await Promise.all([
    teams.homeTeamId ? loadRecent(teams.homeTeamId) : Promise.resolve<RecentResult[]>([]),
    teams.awayTeamId ? loadRecent(teams.awayTeamId) : Promise.resolve<RecentResult[]>([]),
    teams.homeTeamId && teams.awayTeamId
      ? loadHeadToHead(teams.homeTeamId, teams.awayTeamId)
      : Promise.resolve<RecentResult[]>([]),
    loadStatRows(matchId),
    loadEvents(matchId),
  ]);

  // Nothing at all to go on: say so rather than returning a flat 50/50 as if
  // it were a reading.
  if (!homeRecent.length && !awayRecent.length && !headToHead.length) {
    return res.status(502).json({
      error: `No momentum inputs are available for match ${matchId}`,
      hint: "Recent form arrives once both teams have played this season.",
      code: "MOMENTUM_UNAVAILABLE",
    });
  }

  const payload = buildMomentum({
    matchId,
    homeTeam: teams.homeTeam,
    awayTeam: teams.awayTeam,
    homeTeamId: teams.homeTeamId,
    awayTeamId: teams.awayTeamId,
    homeRecent,
    awayRecent,
    headToHead,
    statistics,
    events,
    via: "server",
  });

  momentumCache.set(matchId, payload);
  return res.json(payload);
};
