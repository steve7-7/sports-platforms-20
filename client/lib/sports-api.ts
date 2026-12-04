/**
 * Browser-side data access with automatic relay fallback.
 *
 * 1. Try the app's own API (`/api/...`). On Vercel/Netlify/a normal host the
 *    server has internet access and this returns fresh provider data.
 * 2. If the server cannot reach the provider (e.g. a sandbox whose egress
 *    firewall blocks sports.highlightly.net), call the Supabase Edge Function
 *    relay directly. The relay runs on Supabase's network, so live events stay
 *    reachable from anywhere, including locked-down preview environments.
 *
 * Relay config (set in .env / Vercel / Netlify, all VITE_ so the browser can
 * read them — only the public anon key is used):
 *   VITE_SUPABASE_URL=https://<ref>.supabase.co
 *   VITE_SUPABASE_ANON_KEY=<publishable anon key>
 *   VITE_SUPABASE_RELAY=sports-relay          (optional, defaults to sports-relay)
 */

import {
  buildBoxScore,
  zonesForTable,
  buildLiveMatchesResponse,
  buildMatchStatistics,
  type HighlightlyMatch,
  type LeagueSummary,
  type LeaguesResponse,
  type LiveMatchesResponse,
  type BoxScoreResponse,
  type LineupsResponse,
  type MatchDetailResponse,
  type MatchStatisticsResponse,
  type MomentumResponse,
  type PlayerResponse,
  type PlayerSearchResponse,
} from '@shared/sports-core';

const RELAY_TIMEOUT_MS = 15000;
const SERVER_TIMEOUT_MS = 12000;

export type DataSource = 'server' | 'relay' | 'snapshot';

export interface FetchMeta {
  source: DataSource;
  /** Present when the server leg failed before the relay succeeded. */
  serverError?: string;
  /** True when both legs failed. */
  failed?: boolean;
}

export interface LiveMatchesResult extends Omit<LiveMatchesResponse, 'source'> {
  source_: DataSource;
  serverError?: string;
}

const env = (import.meta as unknown as { env: Record<string, string | undefined> }).env ?? {};

/** Build a relay URL for a route, or null when the relay is not configured. */
export function relayUrl(route: string, params: Record<string, string> = {}): string | null {
  const base = env.VITE_SUPABASE_URL?.replace(/\/+$/, '');
  const fn = env.VITE_SUPABASE_RELAY || 'sports-relay';
  if (!base) return null;
  const search = new URLSearchParams(params);
  search.set('path', route.replace(/^\/+/, ''));
  return `${base}/functions/v1/${fn}?${search.toString()}`;
}

export function isRelayConfigured(): boolean {
  return Boolean(env.VITE_SUPABASE_URL);
}

async function fetchJson(
  url: string,
  timeoutMs: number,
  headers: Record<string, string> = {},
): Promise<{ ok: boolean; status: number; data: any; error?: string }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { headers, signal: controller.signal });
    const text = await res.text();
    let data: any = null;
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      data = null;
    }
    if (!res.ok) {
      return {
        ok: false,
        status: res.status,
        data,
        error: data?.error || data?.message || `HTTP ${res.status}`,
      };
    }
    return { ok: true, status: res.status, data };
  } catch (err) {
    const name = (err as Error)?.name;
    return {
      ok: false,
      status: 0,
      data: null,
      error: name === 'AbortError' ? `Request timed out after ${timeoutMs}ms` : (err as Error)?.message || 'Network error',
    };
  } finally {
    clearTimeout(timer);
  }
}


/**
 * Read a mirrored snapshot. Tries the GitHub Contents API first (some networks
 * allow api.github.com but block raw.githubusercontent.com), then a plain
 * static base URL. Returns the inner payload or null.
 */
async function readSnapshotFile(
  staticBase: string | undefined,
  repo: string | undefined,
  branch: string | undefined,
  name: string,
): Promise<any | null> {
  if (repo) {
    const ref = branch || 'sports-snapshots';
    const api = await fetchJson(
      `https://api.github.com/repos/${repo}/contents/${name}.json?ref=${ref}`,
      10000,
      { accept: 'application/vnd.github+json' },
    );
    if (api.ok && api.data?.content) {
      try {
        const text = atob(String(api.data.content).replace(/\n/g, ''));
        const parsed = JSON.parse(text);
        return parsed.payload ?? parsed;
      } catch {
        /* fall through to static URL */
      }
    }
  }
  if (staticBase) {
    const base = staticBase.replace(/\/+$/, '');
    const res = await fetchJson(`${base}/${name}.json`, 10000);
    if (res.ok && res.data) return res.data.payload ?? res.data;
  }
  return null;
}

function relayHeaders(): Record<string, string> {
  const anon = env.VITE_SUPABASE_ANON_KEY;
  return anon ? { apikey: anon, authorization: `Bearer ${anon}` } : {};
}

/** Normalise the various accepted payload shapes into the canonical response. */
function normaliseLivePayload(
  data: any,
  fallback: { date: string; timezone: string },
): LiveMatchesResponse {
  if (!data) throw new Error('Empty response');
  if (Array.isArray(data)) {
    const matches = data as any[];
    return {
      matches,
      count: matches.length,
      liveCount: matches.filter((m) => m.status === 'live' || m.status === 'halftime').length,
      date: fallback.date,
      timezone: fallback.timezone,
      updatedAt: new Date().toISOString(),
      source: 'highlightly',
      cached: false,
    };
  }
  if (Array.isArray(data.matches)) {
    return {
      ...data,
      cached: Boolean(data.cached),
      source: 'highlightly',
      date: data.date || fallback.date,
      timezone: data.timezone || fallback.timezone,
    } as LiveMatchesResponse;
  }
  // Raw provider payload (e.g. someone pointing the app at Highlightly directly).
  if (Array.isArray(data.data)) {
    return buildLiveMatchesResponse(data.data as HighlightlyMatch[], {
      date: fallback.date,
      timezone: fallback.timezone,
      cached: false,
    });
  }
  throw new Error('Unrecognised live matches payload');
}

function todayUtc(): string {
  return new Date().toISOString().slice(0, 10);
}

/**
 * Fetch live matches, trying the app server first and the relay second.
 */
export async function fetchLiveMatches(params: {
  timezone?: string;
  includeUpcoming?: boolean;
  date?: string;
} = {}): Promise<LiveMatchesResult> {
  const { timezone = 'UTC', includeUpcoming = true, date } = params;
  const query = new URLSearchParams({ timezone });
  if (date) query.set('date', date);
  if (!includeUpcoming) query.set('includeUpcoming', 'false');

  // Leg 1: the app's own API.
  const server = await fetchJson(`/api/live-matches?${query}`, SERVER_TIMEOUT_MS);
  const serverPayload = server.ok
    ? normaliseLivePayload(server.data, { date: date || todayUtc(), timezone })
    : null;
  // A snapshot-backed response is stale by design; keep it as a fallback but
  // still try the relay for fresher data first.
  const serverDegraded = Boolean((server.data as { source_?: string } | undefined)?.source_ === 'snapshot');
  if (serverPayload && !serverDegraded) {
    return { ...serverPayload, source_: 'server' };
  }
  const serverError =
    server.data?.error ||
    server.error ||
    (serverDegraded ? 'Server is serving a cached snapshot' : 'Server could not reach the sports API');

  // Leg 2: the Supabase relay, called straight from the browser.
  const relay = relayUrl('live-matches', { timezone, ...(date ? { date } : {}) });
  let relayError = '';
  if (relay) {
    const relayRes = await fetchJson(relay, RELAY_TIMEOUT_MS, relayHeaders());
    if (relayRes.ok) {
      const payload = normaliseLivePayload(relayRes.data, { date: date || todayUtc(), timezone });
      return { ...payload, source_: 'relay', serverError };
    }
    relayError = relayRes.data?.error || relayRes.error || 'unknown error';
  }

  // Leg 3: GitHub-hosted snapshot — the last option in firewalled networks.
  const snapshot = await readSnapshotFile(env.VITE_SNAPSHOT_BASE, env.VITE_SNAPSHOT_REPO, env.VITE_SNAPSHOT_BRANCH, 'live-matches');
  if (snapshot) {
    try {
      const payload = normaliseLivePayload(snapshot, { date: date || todayUtc(), timezone });
      return { ...payload, cached: true, source_: 'snapshot', serverError };
    } catch {
      /* fall through */
    }
  }

  // Nothing fresher worked: fall back to the snapshot the server already had.
  if (serverPayload) {
    return { ...serverPayload, source_: 'snapshot', serverError };
  }

  throw new Error(
    relayError ? `${serverError}. Relay: ${relayError}` : serverError,
  );
}

export async function fetchLeagues(params: { limit?: number; offset?: number } = {}): Promise<{
  leagues: LeagueSummary[];
  total: number;
  count: number;
  limit: number;
  offset: number;
}> {
  const { limit = 50, offset = 0 } = params;
  const query = new URLSearchParams({ limit: String(limit), offset: String(offset) });

  const server = await fetchJson(`/api/leagues?${query}`, SERVER_TIMEOUT_MS);
  if (server.ok) {
    const data = server.data;
    const leagues = Array.isArray(data) ? data : data?.leagues || [];
    return { leagues, total: data?.total ?? leagues.length, count: leagues.length, limit, offset };
  }

  const relay = relayUrl('leagues', { limit: String(limit), offset: String(offset) });
  if (relay) {
    const relayRes = await fetchJson(relay, RELAY_TIMEOUT_MS, relayHeaders());
    if (relayRes.ok && relayRes.data) {
      const data = relayRes.data as LeaguesResponse;
      return {
        leagues: data.leagues || [],
        total: data.total ?? (data.leagues?.length || 0),
        count: data.count ?? (data.leagues?.length || 0),
        limit,
        offset,
      };
    }
  }

  const snapshot = await readSnapshotFile(env.VITE_SNAPSHOT_BASE, env.VITE_SNAPSHOT_REPO, env.VITE_SNAPSHOT_BRANCH, 'leagues');
  if (snapshot) {
    const data = snapshot as LeaguesResponse;
    if (Array.isArray(data?.leagues)) {
      return {
        leagues: data.leagues,
        total: data.total ?? data.leagues.length,
        count: data.count ?? data.leagues.length,
        limit,
        offset,
      };
    }
  }

  throw new Error(server.data?.error || server.error || 'Failed to fetch leagues');
}

export interface StandingsResult {
  groups: Array<{ name: string; rows: any[] }>;
  league: { id: string; name: string; logo?: string; season?: number };
  source_: DataSource;
}

/**
 * Apply qualification zones to a table, whatever layer produced it.
 *
 * Zones are inferred from rank and only make sense for domestic divisions, so
 * this runs on the client as well as the server: the relay and snapshot paths
 * predate the zone logic, and a table arriving from either would otherwise show
 * no legend at all — or, worse, show "relegation" on a 36-team continental
 * table. Running it here makes every path agree.
 */
function withZones<T extends StandingsResult>(payload: T): T {
  const leagueName = payload?.league?.name;
  return {
    ...payload,
    groups: (payload.groups || []).map((group) => ({
      ...group,
      rows: zonesForTable(group.rows || [], leagueName),
    })),
  };
}

/** Standings try the app server, then the relay, then a snapshot mirror. */
export async function fetchStandings(leagueId: string, season: number | string): Promise<StandingsResult> {
  const serverError = 'Standings are only available when the app server can reach the sports API';

  const res = await fetchJson(`/api/leagues/${leagueId}/standings?season=${season}`, SERVER_TIMEOUT_MS);
  // An empty table is still a valid answer from the server (the competition may
  // not publish one for this season). Accepting it here and later rejecting it
  // from the relay made the fallback order inconsistent; a genuinely empty table
  // now means "no table", not "fall through".
  if (res.ok && Array.isArray(res.data?.groups) && res.data.groups.length > 0) {
    return withZones({ ...res.data, source_: 'server' });
  }

  // Relay: the same normalised table, served from Supabase's network.
  const relay = relayUrl('standings', { leagueId, season: String(season) });
  if (relay) {
    const relayRes = await fetchJson(relay, RELAY_TIMEOUT_MS, relayHeaders());
    if (relayRes.ok && relayRes.data?.groups?.length) {
      return withZones({ ...relayRes.data, source_: 'relay' });
    }
  }

  // Snapshot mirror written by a previous successful read.
  const snapshot = await readSnapshotFile(
    env.VITE_SNAPSHOT_BASE,
    env.VITE_SNAPSHOT_REPO,
    env.VITE_SNAPSHOT_BRANCH,
    `standings-${leagueId}-${season}`,
  );
  if (snapshot?.groups?.length) {
    return withZones({ ...snapshot, source_: 'snapshot' });
  }

  throw new Error(res.data?.error || res.error || serverError);
}

/** Confirmed lineups: formations, starting XI and bench for both teams. */
export async function fetchLineups(matchId: string): Promise<LineupsResponse & { source_: DataSource }> {
  const server = await fetchJson(`/api/matches/${encodeURIComponent(matchId)}/lineups`, SERVER_TIMEOUT_MS);
  if (server.ok && server.data && (server.data.home || server.data.away)) {
    return { ...(server.data as LineupsResponse), source_: 'server' };
  }

  const matchRelay = matchRelayUrl(matchId, 'lineups');
  if (matchRelay) {
    const res = await fetchJson(matchRelay, RELAY_TIMEOUT_MS, relayHeaders());
    if (res.ok && res.data && (res.data.home || res.data.away)) {
      return { ...(res.data as LineupsResponse), source_: 'relay' };
    }
  }

  const relay = relayUrl('lineups', { matchId });
  if (relay) {
    const res = await fetchJson(relay, RELAY_TIMEOUT_MS, relayHeaders());
    if (res.ok && res.data && (res.data.home || res.data.away)) {
      return { ...(res.data as LineupsResponse), source_: 'relay' };
    }
  }

  const snapshot = await readSnapshotFile(
    env.VITE_SNAPSHOT_BASE,
    env.VITE_SNAPSHOT_REPO,
    env.VITE_SNAPSHOT_BRANCH,
    `lineups-${matchId}`,
  );
  if (snapshot && (snapshot.home || snapshot.away)) {
    return { ...(snapshot as LineupsResponse), source_: 'snapshot' };
  }

  throw new Error(server.data?.error || server.error || 'Lineups are not published for this match yet');
}

/** Probe both legs and report which one can currently reach live events. */
export async function checkSportsHealth(timezone = 'UTC'): Promise<{
  server: { ok: boolean; error?: string; liveMatches?: number | null; matchesToday?: number | null; responseMs?: number | null };
  relay: { configured: boolean; ok: boolean; error?: string; liveMatches?: number | null; matchesToday?: number | null; responseMs?: number | null };
}> {
  const health: Awaited<ReturnType<typeof checkSportsHealth>> = {
    server: { ok: false },
    relay: { configured: isRelayConfigured(), ok: false },
  };

  const server = await fetchJson(`/api/live-matches/health?timezone=${encodeURIComponent(timezone)}`, SERVER_TIMEOUT_MS);
  if (server.data) {
    health.server = {
      ok: Boolean(server.data.ok),
      error: server.data.error,
      liveMatches: server.data.liveMatches,
      matchesToday: server.data.matchesToday,
      responseMs: server.data.responseMs,
    };
  } else {
    health.server = { ok: false, error: server.error };
  }

  const relay = relayUrl('health', { timezone });
  if (relay) {
    const relayRes = await fetchJson(relay, RELAY_TIMEOUT_MS, relayHeaders());
    if (relayRes.data) {
      health.relay = {
        configured: true,
        ok: Boolean(relayRes.data.ok),
        error: relayRes.data.error,
        liveMatches: relayRes.data.liveMatches,
        matchesToday: relayRes.data.matchesToday,
        responseMs: relayRes.data.responseMs,
      };
    } else {
      health.relay = { configured: true, ok: false, error: relayRes.error };
    }
  }

  return health;
}


/**
 * Dedicated match/events relay function (sports-match). Separate from
 * sports-relay so event feeds keep working even where only this function is
 * reachable, and so the live-scores relay stays untouched.
 */
function matchRelayUrl(
  matchId: string,
  route: 'match' | 'events' | 'lineups' | 'statistics' | 'box-score',
  params: Record<string, string> = {},
): string | null {
  const base = env.VITE_SUPABASE_URL?.replace(/\/+$/, '');
  if (!base) return null;
  const search = new URLSearchParams({ matchId, ...params });
  if (route !== 'match') search.set('route', route);
  return `${base}/functions/v1/${env.VITE_SUPABASE_MATCH_RELAY || 'sports-match'}?${search.toString()}`;
}

/**
 * Match detail + live event feed (goals, assists, cards, substitutions, VAR,
 * penalties, injury-time events). Tries the app API, then the match relay,
 * then the general relay.
 */
/** Local summary so snapshot-only payloads still render the stat chips. */
function summariseClientEvents(events: MatchDetailResponse['events']) {
  let goals = 0, yellowCards = 0, redCards = 0, substitutions = 0, varDecisions = 0, penalties = 0, injuryTimeEvents = 0;
  for (const e of events) {
    switch (e.type) {
      case 'goal':
      case 'ownGoal':
        goals += 1;
        break;
      case 'penalty':
        goals += 1;
        penalties += 1;
        break;
      case 'missedPenalty':
        penalties += 1;
        break;
      case 'yellowCard':
        yellowCards += 1;
        break;
      case 'redCard':
        redCards += 1;
        break;
      case 'substitution':
        substitutions += 1;
        break;
      default:
        if (e.type.startsWith('var')) varDecisions += 1;
    }
    if (e.addedTime > 0) injuryTimeEvents += 1;
  }
  return { total: events.length, goals, yellowCards, redCards, substitutions, varDecisions, penalties, injuryTimeEvents };
}

export async function fetchMatchDetail(
  matchId: string,
  options: { timezone?: string; date?: string } = {},
): Promise<MatchDetailResponse & { source_: DataSource }> {
  const timezone = options.timezone || 'UTC';
  const dateParam = options.date ? { date: options.date } : {};
  const query = new URLSearchParams({ timezone, ...dateParam });

  // Ask every server-side leg first. A snapshot-served match is only accepted
  // as a last resort, because snapshots carry scores but not event feeds.
  const server = await fetchJson(`/api/matches/${encodeURIComponent(matchId)}?${query}`, SERVER_TIMEOUT_MS);
  const serverPayload =
    server.ok && server.data?.match && Array.isArray(server.data.events)
      ? (server.data as MatchDetailResponse & { source_?: string })
      : null;
  const serverError = server.data?.error || server.error || 'Server could not load this match';

  const goodServerPayload = serverPayload && serverPayload.source_ !== 'snapshot' ? serverPayload : null;
  if (goodServerPayload && goodServerPayload.events?.length) {
    return { ...goodServerPayload, source_: 'server' };
  }

  // Match relay (live provider events, runs on Supabase's network).
  const matchRelay = matchRelayUrl(matchId, 'match', { timezone, ...dateParam });
  if (matchRelay) {
    const res = await fetchJson(matchRelay, RELAY_TIMEOUT_MS, relayHeaders());
    if (res.ok && res.data?.match && Array.isArray(res.data.events)) {
      return { ...(res.data as MatchDetailResponse), source_: 'relay' };
    }
  }

  // General relay (kept for older deployments that only have sports-relay).
  const relay = relayUrl('match', { matchId, timezone, ...dateParam });
  if (relay) {
    const res = await fetchJson(relay, RELAY_TIMEOUT_MS, relayHeaders());
    if (res.ok && res.data?.match && Array.isArray(res.data.events) && res.data.events.length) {
      return { ...(res.data as MatchDetailResponse), source_: 'relay' };
    }
  }

  // Per-match snapshot (written by the server or the relay).
  const matchSnapshot = await readSnapshotFile(
    env.VITE_SNAPSHOT_BASE,
    env.VITE_SNAPSHOT_REPO,
    env.VITE_SNAPSHOT_BRANCH,
    `match-${matchId}`,
  );
  if (matchSnapshot?.match) {
    return { ...(matchSnapshot as MatchDetailResponse), source_: 'snapshot' };
  }

  // Day snapshot: still knows the fixture. Pair it with a mirrored event feed.
  const daySnapshot = await readSnapshotFile(
    env.VITE_SNAPSHOT_BASE,
    env.VITE_SNAPSHOT_REPO,
    env.VITE_SNAPSHOT_BRANCH,
    'live-matches',
  );
  const snapMatch = (daySnapshot?.matches || []).find((m: { id?: unknown }) => String(m.id) === String(matchId));
  if (snapMatch) {
    const eventsSnapshot = await readSnapshotFile(
      env.VITE_SNAPSHOT_BASE,
      env.VITE_SNAPSHOT_REPO,
      env.VITE_SNAPSHOT_BRANCH,
      `events-${matchId}`,
    );
    const events = Array.isArray(eventsSnapshot?.events) ? eventsSnapshot.events : [];
    return {
      match: snapMatch,
      events,
      summary:
        eventsSnapshot?.summary ||
        summariseClientEvents(events),
      scoreFromEvents: { home: snapMatch.homeScore || 0, away: snapMatch.awayScore || 0 },
      updatedAt: new Date().toISOString(),
      via: 'snapshot',
      live: snapMatch.status === 'live' || snapMatch.status === 'halftime',
      source_: 'snapshot',
    } as MatchDetailResponse & { source_: DataSource };
  }

  // The server answered, just without events: use it rather than failing.
  if (serverPayload) return { ...serverPayload, source_: 'snapshot' };

  throw new Error(serverError);
}

/** Event feed only — lighter payload for polling timelines. */
export async function fetchMatchEvents(
  matchId: string,
  options: { timezone?: string } = {},
): Promise<{ events: MatchDetailResponse['events']; summary: MatchDetailResponse['summary']; via: string }> {
  const timezone = options.timezone || 'UTC';
  const query = new URLSearchParams({ timezone });

  const server = await fetchJson(`/api/matches/${encodeURIComponent(matchId)}/events?${query}`, SERVER_TIMEOUT_MS);
  if (server.ok && Array.isArray(server.data?.events)) {
    return server.data;
  }

  const matchRelay = matchRelayUrl(matchId, 'events', { timezone });
  if (matchRelay) {
    const matchRelayRes = await fetchJson(matchRelay, RELAY_TIMEOUT_MS, relayHeaders());
    if (matchRelayRes.ok && Array.isArray(matchRelayRes.data?.events)) {
      return matchRelayRes.data;
    }
  }

  const relay = relayUrl('events', { matchId, timezone });
  if (relay) {
    const relayRes = await fetchJson(relay, RELAY_TIMEOUT_MS, relayHeaders());
    if (relayRes.ok && Array.isArray(relayRes.data?.events)) {
      return relayRes.data;
    }
  }

  const eventsSnapshot = await readSnapshotFile(
    env.VITE_SNAPSHOT_BASE,
    env.VITE_SNAPSHOT_REPO,
    env.VITE_SNAPSHOT_BRANCH,
    `events-${matchId}`,
  );
  if (eventsSnapshot && Array.isArray(eventsSnapshot.events)) {
    return eventsSnapshot;
  }

  throw new Error(server.data?.error || server.error || 'Event feed unavailable');
}


/** Team statistics: possession, shots, corners, fouls, cards, passes, xG. */
export async function fetchMatchStatistics(
  matchId: string,
): Promise<MatchStatisticsResponse & { source_: DataSource }> {
  const server = await fetchJson(`/api/matches/${encodeURIComponent(matchId)}/statistics`, SERVER_TIMEOUT_MS);
  if (server.ok && Array.isArray(server.data?.rows) && server.data.rows.length) {
    return { ...(server.data as MatchStatisticsResponse), source_: 'server' };
  }

  const matchRelay = matchRelayUrl(matchId, 'statistics');
  if (matchRelay) {
    const res = await fetchJson(matchRelay, RELAY_TIMEOUT_MS, relayHeaders());
    if (res.ok && Array.isArray(res.data?.rows) && res.data.rows.length) {
      return { ...(res.data as MatchStatisticsResponse), source_: 'relay' };
    }
  }

  const relay = relayUrl('statistics', { matchId });
  if (relay) {
    const res = await fetchJson(relay, RELAY_TIMEOUT_MS, relayHeaders());
    if (res.ok && Array.isArray(res.data?.rows) && res.data.rows.length) {
      return { ...(res.data as MatchStatisticsResponse), source_: 'relay' };
    }
  }

  const snapshot = await readSnapshotFile(
    env.VITE_SNAPSHOT_BASE,
    env.VITE_SNAPSHOT_REPO,
    env.VITE_SNAPSHOT_BRANCH,
    `statistics-${matchId}`,
  );
  // Snapshots hold the raw provider payload, so rebuild the rows client-side.
  if (snapshot) {
    const rebuilt = buildMatchStatistics(matchId, snapshot, { via: 'snapshot' });
    if (rebuilt?.rows.length) return { ...rebuilt, source_: 'snapshot' };
  }

  throw new Error(server.data?.error || server.error || 'Match statistics are not available yet');
}

/** Per-player box score for both teams. */
export async function fetchBoxScore(
  matchId: string,
): Promise<BoxScoreResponse & { source_: DataSource }> {
  const server = await fetchJson(`/api/matches/${encodeURIComponent(matchId)}/box-score`, SERVER_TIMEOUT_MS);
  if (server.ok && (server.data?.home || server.data?.away)) {
    return { ...(server.data as BoxScoreResponse), source_: 'server' };
  }

  const matchRelay = matchRelayUrl(matchId, 'box-score');
  if (matchRelay) {
    const res = await fetchJson(matchRelay, RELAY_TIMEOUT_MS, relayHeaders());
    if (res.ok && (res.data?.home || res.data?.away)) {
      return { ...(res.data as BoxScoreResponse), source_: 'relay' };
    }
  }

  const relay = relayUrl('box-score', { matchId });
  if (relay) {
    const res = await fetchJson(relay, RELAY_TIMEOUT_MS, relayHeaders());
    if (res.ok && (res.data?.home || res.data?.away)) {
      return { ...(res.data as BoxScoreResponse), source_: 'relay' };
    }
  }

  const snapshot = await readSnapshotFile(
    env.VITE_SNAPSHOT_BASE,
    env.VITE_SNAPSHOT_REPO,
    env.VITE_SNAPSHOT_BRANCH,
    `box-score-${matchId}`,
  );
  if (snapshot) {
    const rebuilt = buildBoxScore(matchId, snapshot, { via: 'snapshot' });
    if (rebuilt && (rebuilt.home || rebuilt.away)) return { ...rebuilt, source_: 'snapshot' };
  }

  throw new Error(server.data?.error || server.error || 'Player box score is not available yet');
}

/**
 * Derived momentum for both teams.
 *
 * Highlightly has no momentum endpoint, so the server computes one from recent
 * form, head-to-head and live match data. The relay leg for the raw inputs is
 * handled server-side; from the browser this is a single request.
 */
export async function fetchMomentum(
  matchId: string,
): Promise<MomentumResponse & { source_: DataSource }> {
  const server = await fetchJson(`/api/matches/${encodeURIComponent(matchId)}/momentum`, SERVER_TIMEOUT_MS);
  if (server.ok && server.data && Array.isArray(server.data?.factors)) {
    return { ...(server.data as MomentumResponse), source_: 'server' };
  }

  const snapshot = await readSnapshotFile(
    env.VITE_SNAPSHOT_BASE,
    env.VITE_SNAPSHOT_REPO,
    env.VITE_SNAPSHOT_BRANCH,
    `momentum-${matchId}`,
  );
  if (snapshot && Array.isArray(snapshot.factors)) {
    return { ...(snapshot as MomentumResponse), source_: 'snapshot' };
  }

  throw new Error(server.data?.error || server.error || 'Momentum is not available yet');
}

/**
 * Player name search. This is the only way into player data: the provider
 * addresses everything else by numeric id.
 *
 * No snapshot leg — a search that silently served a stale list would be worse
 * than an honest "unavailable".
 */
export async function searchPlayers(query: string): Promise<PlayerSearchResponse & { source_: DataSource }> {
  const params = new URLSearchParams({ name: query });
  const server = await fetchJson(`/api/players?${params}`, SERVER_TIMEOUT_MS);
  if (server.ok && server.data && Array.isArray(server.data?.players)) {
    return { ...(server.data as PlayerSearchResponse), source_: 'server' };
  }

  throw new Error(server.data?.error || server.error || `No players matched "${query}"`);
}

/**
 * Full player page: profile, season statistics, career totals, transfers.
 *
 * The server merges the provider's summary and statistics routes into one
 * payload. Falls back to a snapshot file so a profile already seen still
 * renders while the provider quota is exhausted.
 */
export async function fetchPlayer(
  playerId: string,
): Promise<PlayerResponse & { source_: DataSource }> {
  const server = await fetchJson(`/api/players/${encodeURIComponent(playerId)}`, SERVER_TIMEOUT_MS);
  if (server.ok && server.data && (server.data as PlayerResponse).id) {
    return { ...(server.data as PlayerResponse), source_: 'server' };
  }

  const snapshot = await readSnapshotFile(
    env.VITE_SNAPSHOT_BASE,
    env.VITE_SNAPSHOT_REPO,
    env.VITE_SNAPSHOT_BRANCH,
    `player-${playerId}`,
  );
  if (snapshot && (snapshot as PlayerResponse).id) {
    return { ...(snapshot as PlayerResponse), source_: 'snapshot' };
  }

  throw new Error(server.data?.error || server.error || 'This player profile is not available yet');
}
