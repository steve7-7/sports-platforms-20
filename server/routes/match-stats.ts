import type { RequestHandler } from "express";
import type { BoxScoreResponse, MatchStatisticsResponse } from "../../shared/sports-core";
import { buildBoxScore, buildMatchStatistics, extractStatisticsSides } from "../../shared/sports-core";
import {
  createCache,
  describeUpstreamFailure,
  fetchFromGithubSnapshot,
  fetchFromRelaySnapshot,
  fetchViaRelay,
  highlightlyFetch,
  publishToGithubSnapshot,
} from "../lib/highlightly-client";

// Provider refreshes match statistics every 5 minutes.
const statsCache = createCache<MatchStatisticsResponse>(2 * 60 * 1000);
const boxCache = createCache<BoxScoreResponse>(2 * 60 * 1000);

function numericId(id: string | string[] | undefined): string | null {
  const value = String(id ?? "");
  return /^\d+$/.test(value) ? value : null;
}

function badRequest(res: Parameters<RequestHandler>[1]) {
  return res.status(400).json({
    error: "matchId must be numeric (Highlightly match id, e.g. 1405583017)",
    code: "BAD_REQUEST",
  });
}

async function mirror(name: string, payload: unknown) {
  try {
    await publishToGithubSnapshot(name, payload);
  } catch {
    /* best effort */
  }
}

interface FixtureNames { home?: string; away?: string }

/**
 * The builders take `homeName`/`awayName`, while name resolution returns
 * `home`/`away`. This adapter keeps the two shapes from drifting apart, which
 * previously failed silently because extra object keys are not type errors.
 */
function sideNameOptions(names: FixtureNames): { homeName?: string; awayName?: string } {
  return {
    ...(names.home ? { homeName: names.home } : {}),
    ...(names.away ? { awayName: names.away } : {}),
  };
}

const fixtureNamesCache = createCache<FixtureNames>(10 * 60 * 1000);

/**
 * The provider's box-score payload identifies teams by id but carries no name,
 * so the fixture is consulted for labels. Every leg is best-effort: the panel
 * still renders with a generic "Home"/"Away" label if nothing resolves.
 */
async function resolveSideNames(matchId: string): Promise<FixtureNames> {
  const cached = fixtureNamesCache.get(matchId);
  if (cached) return cached;

  const names: FixtureNames = {};
  const direct = await highlightlyFetch<any>(`/football/matches/${matchId}`, { revalidateSeconds: 600 });
  const record = extractFixtureRecord(direct.ok ? direct.data : null);
  if (record) {
    names.home = record.homeTeam?.name;
    names.away = record.awayTeam?.name;
  }

  if (!names.home || !names.away) {
    const relay = await fetchViaRelay<any>("match", { matchId });
    const relayed = extractFixtureRecord(relay?.data);
    if (relayed) {
      names.home = names.home || relayed.homeTeam?.name;
      names.away = names.away || relayed.awayTeam?.name;
    }
  }

  // Last resort, and the only provider-free one: the statistics feed labels its
  // sides, so reuse it when the fixture itself is unreachable (shared quota).
  if (!names.home || !names.away) {
    const fromStats = await namesFromStatistics(matchId);
    names.home = names.home || fromStats.home;
    names.away = names.away || fromStats.away;
  }

  if (names.home || names.away) fixtureNamesCache.set(matchId, names);
  return names;
}

/**
 * Read team labels out of the statistics feed. Sides are ordered home then
 * away by the provider, so position is a safe fallback when ids are absent.
 */
async function namesFromStatistics(matchId: string): Promise<FixtureNames> {
  const fromSides = (payload: unknown): FixtureNames => {
    const sides = extractStatisticsSides(payload);
    if (!sides.length) return {};
    return {
      home: sides[0]?.team?.name,
      away: sides[1]?.team?.name || sides[0]?.team?.name,
    };
  };

  // Live statistics first: a snapshot exists only to cover a failed call, so it
  // must not decide the labels while the provider is answering.
  const direct = await highlightlyFetch<unknown>(`/football/statistics/${matchId}`, {
    revalidateSeconds: 300,
  });
  if (direct.ok) {
    const live = fromSides(direct.data);
    if (live.home || live.away) return live;
  }

  const relay = await fetchViaRelay<unknown>("statistics", { matchId });
  if (relay?.data) {
    const relayed = fromSides(relay.data);
    if (relayed.home || relayed.away) return relayed;
  }

  const snapshot =
    (await fetchFromRelaySnapshot<unknown>(`statistics-${matchId}`)) ||
    (await fetchFromGithubSnapshot<unknown>(`statistics-${matchId}`));
  return fromSides(snapshot);
}

/**
 * The stats relay returns the normalised response, not the raw provider payload,
 * so a relay leg must not be fed back through the raw builders (that would drop
 * the data and publish a normalised body over the raw snapshot).
 */
function asNormalisedStatistics(payload: unknown, matchId: string): MatchStatisticsResponse | null {
  const candidate = payload as MatchStatisticsResponse | null;
  if (!candidate || !Array.isArray(candidate.rows) || !candidate.rows.length) return null;
  if (String(candidate.matchId ?? "") !== matchId) return null;
  // Raw provider statistics use {team, statistics}; only a rebuilt response has
  // labelled rows, so both markers are required.
  const firstRow = candidate.rows[0] as { key?: string; label?: string } | undefined;
  if (!firstRow?.key || !firstRow?.label) return null;
  if (!candidate.teams?.home?.name && !candidate.teams?.away?.name) return null;
  return candidate;
}

/**
 * Distinguishes a normalised response from a raw provider payload. Raw teams
 * carry an id and players but no name, so a snapshot that merely looks like
 * `{ home, away }` must not be mistaken for a finished box score - that would
 * skip the name resolution and the player mapping entirely.
 */
function asNormalisedBoxScore(payload: unknown, matchId: string): BoxScoreResponse | null {
  const candidate = payload as BoxScoreResponse | null;
  if (!candidate || (!candidate.home && !candidate.away)) return null;
  if (String(candidate.matchId ?? "") !== matchId) return null;
  const named = [candidate.home, candidate.away].some((team) => Boolean(team?.name));
  if (!named) return null;
  return candidate;
}

function extractFixtureRecord(payload: any): any | null {
  if (!payload) return null;
  const node = Array.isArray(payload) ? payload[0] : payload;
  if (!node || typeof node !== "object") return null;
  const candidate = node.match && typeof node.match === "object" ? node.match : node;
  return candidate && (candidate.homeTeam || candidate.awayTeam) ? candidate : null;
}

/**
 * GET /api/matches/:matchId/statistics
 * Team statistics: possession, shots, corners, fouls, cards, passes and more.
 *
 * Chain: provider -> relay -> relay snapshot -> GitHub snapshot.
 */
export const getMatchStatisticsHandler: RequestHandler = async (req, res) => {
  const matchId = numericId(req.params.matchId);
  if (!matchId) return badRequest(res);

  const cacheKey = matchId;
  if (String(req.query.refresh ?? "") !== "1") {
    const cached = statsCache.get(cacheKey);
    if (cached) return res.json({ ...cached, cached: true });
  }

  const failures: string[] = [];

  // 1. Provider.
  const direct = await highlightlyFetch<unknown>(`/football/statistics/${matchId}`, {
    revalidateSeconds: 300,
  });
  if (direct.ok) {
    // The provider answered. A match with no published statistics is a real
    // answer, not a cue to serve an older capture.
    const names = await resolveSideNames(matchId);
    const payload = buildMatchStatistics(matchId, direct.data, { via: "server", ...sideNameOptions(names) });
    if (payload) {
      statsCache.set(cacheKey, payload);
      void mirror(`statistics-${matchId}`, direct.data);
      return res.json(payload);
    }
    failures.push(`The provider has no readable statistics for match ${matchId}`);
  } else {
    failures.push(describeUpstreamFailure(direct).error);
  }

  // 2. Relay (runs on Supabase's network).
  const relayNames = await resolveSideNames(matchId);
  const relay = await fetchViaRelay<unknown>("statistics", {
    matchId,
    ...(relayNames.home ? { homeName: relayNames.home } : {}),
    ...(relayNames.away ? { awayName: relayNames.away } : {}),
  });
  if (relay?.data) {
    const normalised = asNormalisedStatistics(relay.data, matchId);
    if (normalised) {
      statsCache.set(cacheKey, normalised);
      return res.json(normalised);
    }
    // Same rule for the relay: its answer stands, empty or not.
    const payload = buildMatchStatistics(matchId, relay.data, { via: "relay", ...sideNameOptions(await resolveSideNames(matchId)) });
    if (payload) {
      statsCache.set(cacheKey, payload);
      return res.json(payload);
    }
  }

  // 3. Snapshot mirrors.
  for (const via of ["relay-snapshot", "github-snapshot"] as const) {
    const snapshot =
      via === "relay-snapshot"
        ? await fetchFromRelaySnapshot<unknown>(`statistics-${matchId}`)
        : await fetchFromGithubSnapshot<unknown>(`statistics-${matchId}`);
    const payload =
      asNormalisedStatistics(snapshot, matchId) ||
      buildMatchStatistics(matchId, snapshot, { via, ...sideNameOptions(await resolveSideNames(matchId)) });
    if (payload?.rows.length) {
      statsCache.set(cacheKey, payload);
      return res.json(payload);
    }
  }

  return res.status(502).json({
    error: failures[0] || `Match statistics for ${matchId} are not available yet`,
    hint: "Statistics refresh every five minutes and are not published for every competition.",
    code: "STATISTICS_UNAVAILABLE",
  });
};

/**
 * GET /api/matches/:matchId/box-score
 * Per-player statistics for both teams.
 *
 * Chain: provider -> relay -> relay snapshot -> GitHub snapshot.
 */
export const getMatchBoxScoreHandler: RequestHandler = async (req, res) => {
  const matchId = numericId(req.params.matchId);
  if (!matchId) return badRequest(res);

  const cacheKey = matchId;
  if (String(req.query.refresh ?? "") !== "1") {
    const cached = boxCache.get(cacheKey);
    if (cached) return res.json({ ...cached, cached: true });
  }

  const failures: string[] = [];

  const direct = await highlightlyFetch<unknown>(`/football/box-score/${matchId}`, {
    revalidateSeconds: 300,
  });
  if (direct.ok && direct.data) {
    const names = await resolveSideNames(matchId);
    const payload = buildBoxScore(matchId, direct.data, { via: "server", ...sideNameOptions(names) });
    if (payload?.home || payload?.away) {
      boxCache.set(cacheKey, payload);
      void mirror(`box-score-${matchId}`, direct.data);
      return res.json(payload);
    }
  } else {
    failures.push(describeUpstreamFailure(direct).error);
  }

  const relayNames = await resolveSideNames(matchId);
  const relay = await fetchViaRelay<unknown>("box-score", {
    matchId,
    ...(relayNames.home ? { homeName: relayNames.home } : {}),
    ...(relayNames.away ? { awayName: relayNames.away } : {}),
  });
  if (relay?.data) {
    const normalised = asNormalisedBoxScore(relay.data, matchId);
    if (normalised) {
      boxCache.set(cacheKey, normalised);
      return res.json(normalised);
    }
    const payload = buildBoxScore(matchId, relay.data, { via: "relay", ...sideNameOptions(await resolveSideNames(matchId)) });
    if (payload?.home || payload?.away) {
      boxCache.set(cacheKey, payload);
      return res.json(payload);
    }
  }

  for (const via of ["relay-snapshot", "github-snapshot"] as const) {
    const snapshot =
      via === "relay-snapshot"
        ? await fetchFromRelaySnapshot<unknown>(`box-score-${matchId}`)
        : await fetchFromGithubSnapshot<unknown>(`box-score-${matchId}`);
    const payload =
      asNormalisedBoxScore(snapshot, matchId) ||
      buildBoxScore(matchId, snapshot, { via, ...sideNameOptions(await resolveSideNames(matchId)) });
    if (payload?.home || payload?.away) {
      boxCache.set(cacheKey, payload);
      return res.json(payload);
    }
  }

  return res.status(502).json({
    error: failures[0] || `Player box score for ${matchId} is not available yet`,
    hint: "Box scores appear shortly after kick-off and refresh every five minutes.",
    code: "BOX_SCORE_UNAVAILABLE",
  });
};
