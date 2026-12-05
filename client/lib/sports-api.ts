/**
 * Browser-side data access with automatic relay fallback.
 *
 * 1. Try the app's own API (`/api/...`). Only the local dev server serves it;
 *    on the deployed static site the call fails fast and step 2 takes over.
 * 2. If the server cannot reach the provider (e.g. a sandbox whose egress
 *    firewall blocks sports.highlightly.net), call the Supabase Edge Function
 *    relay directly. The relay runs on Supabase's network, so live events stay
 *    reachable from anywhere, including locked-down preview environments.
 *
 * Relay config (set in .env, all VITE_ so the browser can read them — only the
 * public anon key is used):
 *   VITE_SUPABASE_URL=https://<ref>.supabase.co
 *   VITE_SUPABASE_ANON_KEY=<publishable anon key>
 *   VITE_SUPABASE_RELAY=sports-relay          (optional, defaults to sports-relay)
 */

import {
  buildAmericanFootballMatches,
  buildAmericanFootballStandings,
  buildBoxScore,
  buildBasketballForm,
  buildBasketballHeadToHead,
  buildBasketballLeagues,
  buildBasketballMatchDetail,
  buildBasketballMatches,
  buildBasketballStandings,
  buildBasketballTeam,
  buildMomentum,
  buildPlayerResponse,
  parsePlayerSearch,
  parseRecentResults,
  extractStatisticsSides,
  mapBasketballCountries,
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
  type BasketballFormResponse,
  type BasketballHeadToHeadResponse,
  type BasketballLeaguesResponse,
  type BasketballMatchDetailResponse,
  type BasketballMatchesResponse,
  type BasketballStandingsResponse,
  type AmericanFootballMatchesResponse,
  type AmericanFootballStandingsResponse,
  type BasketballTeamResponse,
  type MatchEvent,
  type MatchStatRow,
  type RecentResult,
  type PlayerSearchResponse,
} from '@shared/sports-core';

const RELAY_TIMEOUT_MS = 15000;
const SERVER_TIMEOUT_MS = 12000;

export type DataSource = 'server' | 'relay' | 'snapshot' | 'espn';

/** Sports news is ESPN-sourced, so it carries its own small result shape. */

export interface FetchMeta {
  source: DataSource;
  /** Present when the server leg failed before the relay succeeded. */
  serverError?: string;
  /** True when both legs failed. */
  failed?: boolean;
}

export interface LiveMatchesResult extends Omit<LiveMatchesResponse, 'source'> {
  source_: DataSource;
  /** Upstream that produced the figures, when a leg reports one. */
  source?: LiveMatchesResponse['source'];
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

/**
 * Basketball has its own edge function, keyed by `route` rather than `path`,
 * because it is a separate provider namespace.
 */
export function basketballRelayUrl(route: string, params: Record<string, string> = {}): string | null {
  const base = env.VITE_SUPABASE_URL?.replace(/\/+$/, '');
  const fn = env.VITE_SUPABASE_BASKETBALL_RELAY || 'sports-basketball';
  if (!base) return null;
  const search = new URLSearchParams(params);
  search.set('route', route);
  return `${base}/functions/v1/${fn}?${search.toString()}`;
}

/**
 * American football has its own edge function too, for the same reason as
 * basketball: a separate provider namespace with its own shapes.
 */
/**
 * News has its own edge function: it talks to ESPN rather than the sports
 * provider, so it must not share that function's key or error handling.
 */
export function newsRelayUrl(feedId: string, params: Record<string, string> = {}): string | null {
  const base = env.VITE_SUPABASE_URL?.replace(/\/+$/, '');
  const fn = env.VITE_SUPABASE_NEWS_RELAY || 'sports-news';
  if (!base) return null;
  const search = new URLSearchParams(params);
  search.set('feed', feedId);
  return `${base}/functions/v1/${fn}?${search.toString()}`;
}

/**
 * The full-catalogue edge function: all 17 sports, every league ESPN publishes.
 *
 * Kept separate from the football scoreboard function because a full sweep is
 * a different cost profile (hundreds of upstream calls, server-side caches)
 * and must never slow down the football chain that already works.
 */
export function espnCatalogueRelayUrl(
  params: { sport?: string; league?: string; all?: boolean; catalogue?: boolean; refresh?: boolean } = {},
): string | null {
  const base = env.VITE_SUPABASE_URL?.replace(/\/+$/, '');
  const fn = env.VITE_SUPABASE_ESPN_CATALOGUE_RELAY || 'sports-espn-catalogue';
  if (!base) return null;
  const search = new URLSearchParams();
  if (params.catalogue) search.set('catalogue', '1');
  if (params.all) search.set('all', '1');
  if (params.sport) search.set('sport', params.sport);
  if (params.league) search.set('league', params.league);
  if (params.refresh) search.set('refresh', '1');
  return `${base}/functions/v1/${fn}?${search.toString()}`;
}

/**
 * ESPN scoreboards have their own edge function: a different upstream, no API
 * key, and separate caching. Sharing the Highlightly relay's `path` parameter
 * would send ESPN-derived paths to a function that only understands provider
 * routes.
 */
export function espnScoreboardRelayUrl(
  params: { league?: string; all?: boolean; dates?: string } = {},
): string | null {
  const base = env.VITE_SUPABASE_URL?.replace(/\/+$/, '');
  const fn = env.VITE_SUPABASE_ESPN_RELAY || 'sports-espn-scoreboard';
  if (!base) return null;
  const search = new URLSearchParams();
  if (params.all) search.set('all', '1');
  else if (params.league) search.set('league', params.league);
  if (params.dates) search.set('dates', params.dates);
  return `${base}/functions/v1/${fn}?${search.toString()}`;
}

export function americanFootballRelayUrl(
  route: string,
  params: Record<string, string> = {},
): string | null {
  const base = env.VITE_SUPABASE_URL?.replace(/\/+$/, '');
  const fn = env.VITE_SUPABASE_AF_RELAY || 'sports-american-football';
  if (!base) return null;
  const search = new URLSearchParams(params);
  search.set('route', route);
  return `${base}/functions/v1/${fn}?${search.toString()}`;
}

/**
 * Error thrown by the basketball fetchers. `code` is the relay's machine code
 * (e.g. UPSTREAM_RATE_LIMITED) so callers can branch on the cause instead of
 * pattern-matching English text.
 */
export class SportsApiError extends Error {
  code?: string;
  status?: number;
  constructor(message: string, options: { code?: string; status?: number } = {}) {
    super(message);
    this.name = 'SportsApiError';
    this.code = options.code;
    this.status = options.status;
  }
}

const RATE_LIMIT_MESSAGE = 'Sports API rate limit reached — the daily quota is exhausted';

function looksRateLimited(payload: any): boolean {
  return (
    payload?.code === 'UPSTREAM_RATE_LIMITED' ||
    payload?.upstreamStatus === 429 ||
    // A 429 from the relay can carry an empty body, so the HTTP status is the
    // only signal. Without this the UI reported a generic failure instead of
    // the actual exhausted-quota cause.
    payload?.status === 429 ||
    /rate limit|daily request limits|quota/i.test(String(payload?.error ?? payload?.message ?? ''))
  );
}

/**
 * Turn the two failure payloads into one error for the UI.
 *
 * Precedence matters: a relay 429 explains the outage far better than the
 * server's internal "no API key on this deployment" note, and internal config
 * details must never reach the page.
 */
function upstreamFailure(serverPayload: any, relayPayload: any, fallback: string): SportsApiError {
  if (looksRateLimited(relayPayload) || looksRateLimited(serverPayload)) {
    return new SportsApiError(RATE_LIMIT_MESSAGE, {
      code: 'UPSTREAM_RATE_LIMITED',
      status: 429,
    });
  }

  const rawServer = String(serverPayload?.error ?? serverPayload?.message ?? '');
  // A bare status ("HTTP 404") is an implementation detail, not a message for
  // a reader; fall back to the caller's description instead.
  const raw = !rawServer || /^HTTP \d{3}$/.test(rawServer) ? fallback : rawServer;
  const code = serverPayload?.code || undefined;

  if (/not configured|api key/i.test(raw)) {
    return new SportsApiError(`${fallback}. The data service is not configured on this deployment.`, {
      code: code || 'NOT_CONFIGURED',
      status: serverPayload?.upstreamStatus,
    });
  }

  return new SportsApiError(raw, { code, status: serverPayload?.upstreamStatus });
}

/**
 * Player search and profiles live in their own edge function, keyed by `route`
 * (`players` for a search, `player` for one profile).
 */
export function playerRelayUrl(params: Record<string, string>): string | null {
  const base = env.VITE_SUPABASE_URL?.replace(/\/+$/, '');
  const fn = env.VITE_SUPABASE_PLAYERS_RELAY || 'sports-players';
  if (!base) return null;
  const search = new URLSearchParams(params);
  return `${base}/functions/v1/${fn}?${search.toString()}`;
}

/** Momentum inputs (recent form, head-to-head) live in their own function. */
export function momentumRelayUrl(route: string, params: Record<string, string> = {}): string | null {
  const base = env.VITE_SUPABASE_URL?.replace(/\/+$/, '');
  const fn = env.VITE_SUPABASE_MOMENTUM_RELAY || 'sports-momentum';
  if (!base) return null;
  const search = new URLSearchParams(params);
  search.set('route', route);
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
/**
 * When a snapshot was published, taken from the mirror commit itself.
 *
 * Snapshots are only ever a fallback, so how old one is matters as much as its
 * contents: a scoreboard from three days ago is misleading, and the UI needs to
 * say so rather than presenting stale scores as current. Kept in a side map
 * rather than on the payload so the value survives `payload.payload` unwrapping
 * without changing any response shape.
 */
export const snapshotMeta = new WeakMap<object, { capturedAt?: string; stale: boolean }>();

/** Anything older than this is labelled as stale in the UI. */
const SNAPSHOT_STALE_MS = 3 * 60 * 60 * 1000;

export interface SnapshotInfo {
  capturedAt?: string;
  stale: boolean;
}

/**
 * Capture info for a payload, if it came from a snapshot.
 *
 * Read from a plain `snapshot_` property rather than only the WeakMap: every
 * fetcher returns `{ ...snapshot, source_: 'snapshot' }`, and a spread copies
 * own enumerable properties but would lose a WeakMap entry keyed on the
 * original object.
 */
export function snapshotInfo(payload: unknown): SnapshotInfo | undefined {
  if (!payload || typeof payload !== 'object') return undefined;
  const own = (payload as { snapshot_?: SnapshotInfo }).snapshot_;
  if (own && typeof own.stale === 'boolean') return own;
  return snapshotMeta.get(payload as object);
}

/**
 * Copy capture info from the raw snapshot onto the payload derived from it.
 *
 * Builders (`buildMatchStatistics`, `buildBasketballTeam`, …) return fresh
 * objects, so the marker on the file's contents would otherwise be lost and the
 * UI could not say how old the figures are.
 */
function carrySnapshotInfo(target: any, from: any): any {
  const info = from && typeof from === 'object' ? snapshotMeta.get(from) : undefined;
  if (target && typeof target === 'object' && info) {
    try {
      Object.defineProperty(target, 'snapshot_', { value: info, enumerable: true, configurable: true });
    } catch {
      /* frozen: the WeakMap path still works where identity is preserved */
    }
  }
  return target;
}

function noteSnapshot(payload: any, capturedAt?: string): any {
  if (payload && typeof payload === 'object') {
    const age = capturedAt ? Date.now() - new Date(capturedAt).getTime() : Number.POSITIVE_INFINITY;
    const info: SnapshotInfo = {
      capturedAt,
      stale: !capturedAt || !Number.isFinite(age) || age > SNAPSHOT_STALE_MS,
    };
    snapshotMeta.set(payload, info);
    try {
      // Survives the spreads the fetchers use when tagging `source_`.
      Object.defineProperty(payload, 'snapshot_', { value: info, enumerable: true, configurable: true });
    } catch {
      /* frozen payload: the WeakMap still has it */
    }
  }
  return payload;
}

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
        // `atob` yields one char per byte, so decoding UTF-8 straight from it
        // mangles every non-ASCII character (accents in team names, "°" in a
        // temperature). Go through bytes and let TextDecoder do the decoding.
        const binary = atob(String(api.data.content).replace(/\n/g, ''));
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
        const text = new TextDecoder('utf-8').decode(bytes);
        const parsed = JSON.parse(text);
        // The Contents API returns no commit date (there is no `git_url_commit`
        // member — the response carries sha, git_url and size only), so asking
        // it for one always produced undefined. Every snapshot was therefore
        // marked stale and every live row was demoted to "FT", however fresh
        // the data actually was.
        //
        // The snapshot records its own capture time, so use that: the envelope
        // wins when present, then the payload's own timestamp.
        const pick = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : undefined);
        const capturedAt = pick(parsed?.updatedAt) ?? pick(parsed?.payload?.updatedAt);
        return noteSnapshot(parsed.payload ?? parsed, capturedAt);
      } catch {
        /* fall through to static URL */
      }
    }
  }
  if (staticBase) {
    const base = staticBase.replace(/\/+$/, '');
    const res = await fetchJson(`${base}/${name}.json`, 10000);
    if (res.ok && res.data) return noteSnapshot(res.data.payload ?? res.data);
  }
  return null;
}

/**
 * Auth headers for the Supabase Edge Functions.
 *
 * `sb_publishable_...` keys are opaque strings, not JWTs. Supabase's docs are
 * specific: send publishable keys on `apikey` only. Repeating the key on
 * `Authorization: Bearer` makes the platform try to parse it as a JWT and
 * reject the request with "Invalid JWT" before the function runs — which is
 * exactly what a `Bearer sb_publishable_...` produced here.
 *
 * Legacy `eyJ...` anon keys ARE JWTs and are accepted either way, so they keep
 * the bearer header for older gateways.
 */
function relayHeaders(): Record<string, string> {
  const key = env.VITE_SUPABASE_ANON_KEY;
  if (!key) return {};
  return key.startsWith('eyJ')
    ? { apikey: key, authorization: `Bearer ${key}` }
    : { apikey: key };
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
 * ESPN scoreboards, as a supplementary football source.
 *
 * This is deliberately *not* a primary leg: Highlightly stays at the head of
 * every chain. ESPN is consulted when the primary legs fail, and its fixtures
 * are merged in so a Highlightly outage degrades to "fewer leagues" rather
 * than "no scores".
 *
 * Returns [] rather than throwing: a missing supplement must never turn a
 * working page into an error.
 */
/**
 * Fetch ESPN's full catalogue: every league across all 17 sports.
 *
 * The heavy lifting is server-side (the edge function holds the league list and
 * per-league caches, and only rechecks a league with no fixtures every ten
 * minutes). From the browser this is one request.
 *
 * Returns `[]` on any failure: this is an additive source and must never be
 * able to break the chain that already works.
 */
export async function fetchEspnCatalogueMatches(
  params: { sport?: string; date?: string } = {},
): Promise<import('@shared/sports-core').LiveMatch[]> {
  const mapper = await import('@shared/espn-matches');
  const query = params.date ? { dates: params.date.replace(/-/g, '') } : undefined;

  const attempts: string[] = [];
  const relay = espnCatalogueRelayUrl({ sport: params.sport });
  if (relay) attempts.push(relay);
  // Dev: the Express route mirrors the same handler.
  attempts.push(
    `/api/espn/catalogue${params.sport ? `?sport=${encodeURIComponent(params.sport)}` : ''}`,
  );

  for (const url of attempts) {
    try {
      const res = await fetchJson(url, RELAY_TIMEOUT_MS, relayHeaders());
      if (!res.ok) continue;
      const payload = res.data?.payload ?? res.data;
      // The function already returns mapped LiveMatch rows. Re-mapping would
      // drop fields it computed (league names, clock), so pass through when the
      // shape is already ours and only map raw ESPN envelopes.
      if (Array.isArray(payload?.matches) && payload.matches.every(isLiveMatchShaped)) {
        return payload.matches as import('@shared/sports-core').LiveMatch[];
      }
      if (Array.isArray(payload?.events)) {
        return mapper.mapEspnScoreboard(payload, {}).matches;
      }
    } catch {
      /* try the next transport */
    }
  }
  return [];
}

/** Does this already look like one of our `LiveMatch` rows? */
function isLiveMatchShaped(row: any): boolean {
  return Boolean(row) && typeof row.homeTeam === 'string' && typeof row.status === 'string';
}

/** The league list itself: every sport and league ESPN publishes. */
export async function fetchEspnCatalogue(): Promise<{
  leagues: import('@shared/espn-catalogue').EspnLeagueRef[];
  sports: import('@shared/espn-catalogue').EspnSport[];
  failed?: string[];
} | null> {
  const attempts: string[] = [];
  const relay = espnCatalogueRelayUrl({ catalogue: true });
  if (relay) attempts.push(relay);
  attempts.push('/api/espn/catalogue?list=1');

  for (const url of attempts) {
    try {
      const res = await fetchJson(url, RELAY_TIMEOUT_MS, relayHeaders());
      if (!res.ok) continue;
      const payload = res.data?.payload ?? res.data;
      if (Array.isArray(payload?.leagues)) {
        return {
          leagues: payload.leagues,
          sports: payload.sports ?? (await import('@shared/espn-catalogue')).ESPN_SPORTS,
          failed: payload.failed,
        };
      }
    } catch {
      /* next transport */
    }
  }
  // Offline: the bundled seed still describes the catalogue.
  const { ESPN_LEAGUE_SEED, ESPN_SPORTS } = await import('@shared/espn-catalogue');
  return { leagues: ESPN_LEAGUE_SEED, sports: ESPN_SPORTS };
}

async function fetchEspnScoreboards(params: { date?: string } = {}): Promise<import('@shared/sports-core').LiveMatch[]> {
  const leagues = (await import('@shared/espn-matches')).ESPN_SOCCER_LEAGUES;
  const mapper = await import('@shared/espn-matches');

  const results = await Promise.all(
    leagues.map(async (league) => {
      // The browser cannot call ESPN directly (no CORS headers), so try the
      // ESPN-relay Edge Function first — that is the production path — then the
      // local Express route, which is what runs under `npm run dev`.
      const dates = params.date ? params.date.replace(/-/g, '') : undefined;
      const attempts: string[] = [];
      const relay = espnScoreboardRelayUrl({ league: league.slug, dates });
      if (relay) attempts.push(relay);
      attempts.push(
        `/api/espn/scoreboard?league=${encodeURIComponent(league.slug)}${dates ? `&dates=${dates}` : ''}`,
      );

      for (const url of attempts) {
        try {
          const res = await fetchJson(url, RELAY_TIMEOUT_MS, relayHeaders());
          if (!res.ok) continue;
          // The Edge Function returns the mapped payload; the Express route
          // does too, but older mirrors wrap it in `payload`.
          const payload = res.data?.payload ?? res.data;
          const mapped = mapper.mapEspnScoreboard(payload, { leagueName: league.name }).matches;
          if (mapped.length > 0) return mapped;
        } catch {
          /* try the next transport */
        }
      }
      return [];
    }),
  );

  return results.flat();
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

  // Leg 3: ESPN. Highlightly is down but ESPN is a different company with a
  // separate quota, so this is the most likely place to find live sport.
  //
  // Football first: the 17 covered competitions have a dedicated function with
  // a small, predictable cost. Only when that turns up nothing do we ask the
  // full-catalogue function, which sweeps all 17 sports and is far heavier.
  // Merging rather than replacing means a busy football day never pays for it.
  let espnMatches = await fetchEspnScoreboards({ date });
  if (espnMatches.length === 0) {
    const catalogueMatches = await fetchEspnCatalogueMatches({ date });
    if (catalogueMatches.length > 0) espnMatches = catalogueMatches;
  }
  if (espnMatches.length > 0) {
    return {
      matches: espnMatches,
      count: espnMatches.length,
      liveCount: espnMatches.filter((m) => m.status === 'live' || m.status === 'halftime').length,
      date: date || todayUtc(),
      timezone,
      updatedAt: new Date().toISOString(),
      source: 'espn',
      cached: false,
      source_: 'espn' as DataSource,
      serverError: relayError ? `${serverError}. Relay: ${relayError}` : serverError,
    };
  }

  // Leg 4: GitHub-hosted snapshot — the last option in firewalled networks.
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
  let relayFailure: any = null;

  const server = await fetchJson(`/api/leagues?${query}`, SERVER_TIMEOUT_MS);
  if (server.ok) {
    const data = server.data;
    const leagues = Array.isArray(data) ? data : data?.leagues || [];
    return { leagues, total: data?.total ?? leagues.length, count: leagues.length, limit, offset };
  }

  const relay = relayUrl('leagues', { limit: String(limit), offset: String(offset) });
  if (relay) {
    const relayRes = await fetchJson(relay, RELAY_TIMEOUT_MS, relayHeaders());
    if (!relayRes.ok) relayFailure = { status: relayRes.status, ...(relayRes.data ?? {}) };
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

  throw upstreamFailure(server.data, relayFailure, 'Football leagues are unavailable right now');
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
  // An empty table is still a valid answer (the competition may not publish one
  // for this season). Any live leg that answers wins; only a failure or rate
  // limit lets the snapshot speak.
  if (res.ok && Array.isArray(res.data?.groups)) {
    return withZones({ ...res.data, source_: 'server' });
  }

  // Relay: the same normalised table, served from Supabase's network.
  const relay = relayUrl('standings', { leagueId, season: String(season) });
  if (relay) {
    const relayRes = await fetchJson(relay, RELAY_TIMEOUT_MS, relayHeaders());
    if (relayRes.ok && Array.isArray(relayRes.data?.groups)) {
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
    return withZones({ ...carrySnapshotInfo({ ...snapshot }, snapshot), source_: 'snapshot' });
  }

  throw new Error(res.data?.error || res.error || serverError);
}

/** Confirmed lineups: formations, starting XI and bench for both teams. */
export async function fetchLineups(matchId: string): Promise<LineupsResponse & { source_: DataSource }> {
  let relayFailure: any = null;
  const server = await fetchJson(`/api/matches/${encodeURIComponent(matchId)}/lineups`, SERVER_TIMEOUT_MS);
  if (server.ok && server.data && (server.data.home || server.data.away)) {
    return { ...(server.data as LineupsResponse), source_: 'server' };
  }

  const matchRelay = matchRelayUrl(matchId, 'lineups');
  if (matchRelay) {
    const res = await fetchJson(matchRelay, RELAY_TIMEOUT_MS, relayHeaders());
    if (!res.ok) relayFailure = { status: res.status, ...(res.data ?? {}) };
    if (res.ok && res.data && (res.data.home || res.data.away)) {
      return { ...(res.data as LineupsResponse), source_: 'relay' };
    }
  }

  const relay = relayUrl('lineups', { matchId });
  if (relay) {
    const res = await fetchJson(relay, RELAY_TIMEOUT_MS, relayHeaders());
    if (!res.ok) relayFailure = { status: res.status, ...(res.data ?? {}) };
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

  throw upstreamFailure(server.data, relayFailure, 'Lineups are not published for this match yet');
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
/**
 * Match-scoped feeds, routed to the function that actually serves them.
 *
 * `sports-match` handles detail, events and lineups. Statistics and box score
 * live in `sports-stats-v2` and are keyed by `route`, so sending them here
 * would hit a function that ignores the route and answers with match detail —
 * the payload then fails the caller's shape check and the feed silently
 * degrades even though it worked.
 */
function matchRelayUrl(
  matchId: string,
  route: 'match' | 'events' | 'lineups' | 'statistics' | 'box-score',
  params: Record<string, string> = {},
): string | null {
  const base = env.VITE_SUPABASE_URL?.replace(/\/+$/, '');
  if (!base) return null;
  const search = new URLSearchParams({ matchId, ...params });

  if (route === 'statistics' || route === 'box-score') {
    const statsFn = env.VITE_SUPABASE_STATS_RELAY || 'sports-stats-v2';
    search.set('route', route);
    return `${base}/functions/v1/${statsFn}?${search.toString()}`;
  }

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

  // A match with no events yet (pre-match) is a live answer, not a miss.
  const goodServerPayload = serverPayload && serverPayload.source_ !== 'snapshot' ? serverPayload : null;
  if (goodServerPayload) {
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
    if (res.ok && res.data?.match && Array.isArray(res.data.events)) {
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
  let relayFailure: any = null;
  const timezone = options.timezone || 'UTC';
  const query = new URLSearchParams({ timezone });

  const server = await fetchJson(`/api/matches/${encodeURIComponent(matchId)}/events?${query}`, SERVER_TIMEOUT_MS);
  if (server.ok && Array.isArray(server.data?.events)) {
    return server.data;
  }

  const matchRelay = matchRelayUrl(matchId, 'events', { timezone });
  if (matchRelay) {
    const matchRelayRes = await fetchJson(matchRelay, RELAY_TIMEOUT_MS, relayHeaders());
    if (!matchRelayRes.ok) relayFailure = { status: matchRelayRes.status, ...(matchRelayRes.data ?? {}) };
    if (matchRelayRes.ok && Array.isArray(matchRelayRes.data?.events)) {
      return matchRelayRes.data;
    }
  }

  const relay = relayUrl('events', { matchId, timezone });
  if (relay) {
    const relayRes = await fetchJson(relay, RELAY_TIMEOUT_MS, relayHeaders());
    if (!relayRes.ok) relayFailure = { status: relayRes.status, ...(relayRes.data ?? {}) };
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

  throw upstreamFailure(server.data, relayFailure, 'The event feed is unavailable right now');
}


/** Team statistics: possession, shots, corners, fouls, cards, passes, xG. */
export async function fetchMatchStatistics(
  matchId: string,
): Promise<MatchStatisticsResponse & { source_: DataSource }> {
  let relayFailure: any = null;
  const server = await fetchJson(`/api/matches/${encodeURIComponent(matchId)}/statistics`, SERVER_TIMEOUT_MS);
  if (server.ok && Array.isArray(server.data?.rows)) {
    return { ...(server.data as MatchStatisticsResponse), source_: 'server' };
  }

  const matchRelay = matchRelayUrl(matchId, 'statistics');
  if (matchRelay) {
    const res = await fetchJson(matchRelay, RELAY_TIMEOUT_MS, relayHeaders());
    if (!res.ok) relayFailure = { status: res.status, ...(res.data ?? {}) };
    if (res.ok && Array.isArray(res.data?.rows)) {
      return { ...(res.data as MatchStatisticsResponse), source_: 'relay' };
    }
  }

  const relay = relayUrl('statistics', { matchId });
  if (relay) {
    const res = await fetchJson(relay, RELAY_TIMEOUT_MS, relayHeaders());
    if (!res.ok) relayFailure = { status: res.status, ...(res.data ?? {}) };
    if (res.ok && Array.isArray(res.data?.rows)) {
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
    if (rebuilt?.rows.length) return { ...carrySnapshotInfo(rebuilt, snapshot), source_: 'snapshot' };
  }

  throw upstreamFailure(server.data, relayFailure, 'Match statistics are not available yet');
}

/** Per-player box score for both teams. */
export async function fetchBoxScore(
  matchId: string,
): Promise<BoxScoreResponse & { source_: DataSource }> {
  let relayFailure: any = null;
  const server = await fetchJson(`/api/matches/${encodeURIComponent(matchId)}/box-score`, SERVER_TIMEOUT_MS);
  if (server.ok && (server.data?.home || server.data?.away)) {
    return { ...(server.data as BoxScoreResponse), source_: 'server' };
  }

  const matchRelay = matchRelayUrl(matchId, 'box-score');
  if (matchRelay) {
    const res = await fetchJson(matchRelay, RELAY_TIMEOUT_MS, relayHeaders());
    if (!res.ok) relayFailure = { status: res.status, ...(res.data ?? {}) };
    if (res.ok && (res.data?.home || res.data?.away)) {
      return { ...(res.data as BoxScoreResponse), source_: 'relay' };
    }
  }

  const relay = relayUrl('box-score', { matchId });
  if (relay) {
    const res = await fetchJson(relay, RELAY_TIMEOUT_MS, relayHeaders());
    if (!res.ok) relayFailure = { status: res.status, ...(res.data ?? {}) };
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
    if (rebuilt && (rebuilt.home || rebuilt.away)) return { ...carrySnapshotInfo(rebuilt, snapshot), source_: 'snapshot' };
  }

  throw upstreamFailure(server.data, relayFailure, 'Player box score is not available yet');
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

  // Live first, exactly like every other feed: a snapshot is only a fallback
  // for when the provider cannot be reached. Preferring the file while the key
  // is healthy would pin the reading to whatever was captured last — the whole
  // point of momentum is that it moves.
  const derived = await deriveMomentumInBrowser(matchId);
  if (derived) return derived;

  // Only when the live recomputation had nothing to work with does the last
  // captured reading apply.
  const snapshot = await readSnapshotFile(
    env.VITE_SNAPSHOT_BASE,
    env.VITE_SNAPSHOT_REPO,
    env.VITE_SNAPSHOT_BRANCH,
    `momentum-${matchId}`,
  );
  if (snapshot && Array.isArray(snapshot.factors)) {
    return { ...(snapshot as MomentumResponse), source_: 'snapshot' };
  }

  throw upstreamFailure(server.data, null, 'Momentum is not available for this match yet');
}

/**
 * Rebuild momentum without a server.
 *
 * Team identities come from the statistics snapshot (the one feed that
 * reliably carries both team ids), form and head-to-head from the momentum
 * relay, and in-game rows plus events from whatever is mirrored. Returns null
 * when there is nothing to average, rather than inventing a 50/50 reading.
 */
/**
 * Rebuild momentum in the browser from the same live inputs the server uses.
 *
 * Team identity and statistics come from the statistics feed first — the relay
 * there answers with normalised `{ teams, rows }` while the key is healthy, and
 * only a failed call is allowed to consult the last captured statistics. The
 * recent-form legs are live-only: if they answer, this is a live reading.
 */
async function deriveMomentumInBrowser(matchId: string): Promise<(MomentumResponse & { source_: DataSource }) | null> {
  let homeTeam: string | undefined;
  let awayTeam: string | undefined;
  let homeTeamId: string | undefined;
  let awayTeamId: string | undefined;
  let statistics: MatchStatRow[] = [];
  let statsFromSnapshot = false;

  // 1. Live statistics: the relay returns team identity and ready-made rows.
  const statsRelay = matchRelayUrl(matchId, 'statistics');
  if (statsRelay) {
    const res = await fetchJson(statsRelay, RELAY_TIMEOUT_MS, relayHeaders());
    const data = res.ok ? (res.data as any) : null;
    if (data) {
      const liveRows: MatchStatRow[] = Array.isArray(data.rows) ? data.rows : [];
      if (liveRows.length) statistics = liveRows;
      homeTeam = data.teams?.home?.name;
      awayTeam = data.teams?.away?.name;
      homeTeamId = data.teams?.home?.id != null ? String(data.teams.home.id) : undefined;
      awayTeamId = data.teams?.away?.id != null ? String(data.teams.away.id) : undefined;
    }
  }

  // 2. Only if the live statistics could not name both sides, fall back to the
  //    last captured statistics — team names and ids, never the score.
  let statsPayload: unknown = null;
  if (!homeTeam || !awayTeam) {
    statsPayload = await readSnapshotFile(
      env.VITE_SNAPSHOT_BASE,
      env.VITE_SNAPSHOT_REPO,
      env.VITE_SNAPSHOT_BRANCH,
      `statistics-${matchId}`,
    );
    const sides = extractStatisticsSides(statsPayload);
    homeTeam = sides[0]?.team?.name;
    awayTeam = sides[1]?.team?.name;
    homeTeamId = sides[0]?.team?.id != null ? String(sides[0].team.id) : undefined;
    awayTeamId = sides[1]?.team?.id != null ? String(sides[1].team.id) : undefined;
    if (!statistics.length) {
      statistics = buildMatchStatistics(matchId, statsPayload, { via: 'snapshot' })?.rows ?? [];
      statsFromSnapshot = statistics.length > 0;
    }
  }

  if (!homeTeam || !awayTeam) return null;

  const [homeRecent, awayRecent, headToHead, eventsSnapshot] = await Promise.all([
    homeTeamId ? loadRelayRecent('last-five-games', { teamId: homeTeamId }) : Promise.resolve([]),
    awayTeamId ? loadRelayRecent('last-five-games', { teamId: awayTeamId }) : Promise.resolve([]),
    homeTeamId && awayTeamId
      ? loadRelayRecent('head-2-head', { teamIdOne: homeTeamId, teamIdTwo: awayTeamId })
      : Promise.resolve([]),
    readSnapshotFile(
      env.VITE_SNAPSHOT_BASE,
      env.VITE_SNAPSHOT_REPO,
      env.VITE_SNAPSHOT_BRANCH,
      `events-${matchId}`,
    ),
  ]);

  // The recent-form legs are the substance of momentum. If they produced
  // nothing, there is no reading to show and the caller falls back to a
  // captured momentum snapshot instead of inventing a flat 50/50.
  if (!homeRecent.length && !awayRecent.length && !headToHead.length) return null;

  const eventObj = eventsSnapshot as { events?: MatchEvent[] } | MatchEvent[] | null;
  const events: MatchEvent[] = Array.isArray(eventObj)
    ? eventObj
    : Array.isArray(eventObj?.events)
      ? eventObj.events
      : [];

  const payload = buildMomentum({
    matchId,
    homeTeam,
    awayTeam,
    homeTeamId,
    awayTeamId,
    homeRecent,
    awayRecent,
    headToHead,
    statistics,
    events,
    via: 'derived-browser',
  });

  // Statistics that had to come from a file make the reading partly stale, and
  // it is labelled honestly rather than presented as fully live.
  return { ...payload, source_: statsFromSnapshot ? 'snapshot' : 'relay' };
}

/** Recent results or head-to-head straight from the momentum relay. */
async function loadRelayRecent(
  route: 'last-five-games' | 'head-2-head',
  params: Record<string, string>,
): Promise<RecentResult[]> {
  const url = momentumRelayUrl(route, params);
  if (!url) return [];
  const res = await fetchJson(url, RELAY_TIMEOUT_MS, relayHeaders());
  if (!res.ok || !res.data) return [];
  return parseRecentResults(res.data);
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

  // Static hosts (GitHub Pages) have no /api, so the relay is the only path.
  let relayFailure: any = null;
  const relay = playerRelayUrl({ route: 'players', name: query, limit: '25' });
  if (relay) {
    const res = await fetchJson(relay, RELAY_TIMEOUT_MS, relayHeaders());
    if (!res.ok) relayFailure = { status: res.status, ...(res.data ?? {}) };
    if (res.ok && res.data) {
      // Zero matches is a legitimate answer from a working provider.
      const parsed = parsePlayerSearch(res.data, query);
      return { ...parsed, source_: 'relay' };
    }
  }

  throw upstreamFailure(server.data ?? relayFailure, relayFailure, `No players matched "${query}"`);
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

  // The relay returns { summary, statistics } — the same two provider routes
  // the server merges — so the shared builder does the join here instead.
  let relayFailure: any = null;
  const relay = playerRelayUrl({ route: 'player', playerId });
  if (relay) {
    const res = await fetchJson(relay, RELAY_TIMEOUT_MS, relayHeaders());
    if (!res.ok) relayFailure = { status: res.status, ...(res.data ?? {}) };
    if (res.ok && res.data) {
      const built = buildPlayerResponse(
        playerId,
        (res.data as { summary?: unknown }).summary ?? null,
        (res.data as { statistics?: unknown }).statistics ?? null,
        { via: 'relay' },
      );
      if (built) return { ...built, source_: 'relay' };
    }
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

  throw upstreamFailure(server.data, relayFailure, 'This player profile is not available yet');
}

/* ------------------------------------------------------------------ */
/* Basketball                                                          */
/* ------------------------------------------------------------------ */

export interface BasketballMatchesResult extends BasketballMatchesResponse {
  source_: DataSource;
}

/**
 * Basketball scoreboard for a date.
 *
 * Server first, then the basketball relay, then a snapshot for that specific
 * date. Unlike football, an empty day is a normal outcome (off-season), so an
 * empty list is returned rather than thrown.
 */
export async function fetchBasketballMatches(
  params: { date?: string; leagueId?: string; leagueName?: string; season?: string; country?: string; timezone?: string } = {},
): Promise<BasketballMatchesResult> {
  const query = new URLSearchParams();
  const timezone = params.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  if (params.date) query.set('date', params.date);
  query.set('timezone', timezone);
  if (params.leagueId) query.set('leagueId', params.leagueId);
  if (params.leagueName) query.set('leagueName', params.leagueName);
  if (params.season) query.set('season', params.season);
  if (params.country) query.set('country', params.country);

  const server = await fetchJson(`/api/basketball/matches?${query}`, SERVER_TIMEOUT_MS);
  if (server.ok && Array.isArray(server.data?.matches)) {
    return { ...(server.data as BasketballMatchesResponse), source_: 'server' };
  }

  const relayParams: Record<string, string> = { timezone };
  if (params.date) relayParams.date = params.date;
  if (params.leagueId) relayParams.leagueId = params.leagueId;
  if (params.leagueName) relayParams.leagueName = params.leagueName;
  if (params.season) relayParams.season = params.season;
  if (params.country) relayParams.country = params.country;

  let relayFailure: any = null;
  const relay = basketballRelayUrl('basketball-matches', relayParams);
  if (relay) {
    const res = await fetchJson(relay, RELAY_TIMEOUT_MS, relayHeaders());
    if (!res.ok) relayFailure = { status: res.status, ...(res.data ?? {}) };
    if (res.ok && res.data) {
      // The relay returns the raw provider rows; normalise in one place.
      const built = buildBasketballMatches(res.data, {
        date: params.date,
        timezone,
        via: 'relay',
      });
      return { ...built, source_: 'relay' };
    }
  }

  if (params.date) {
    const snapshot = await readSnapshotFile(
      env.VITE_SNAPSHOT_BASE,
      env.VITE_SNAPSHOT_REPO,
      env.VITE_SNAPSHOT_BRANCH,
      `basketball-matches-${params.date}`,
    );
    // The mirror can hold either a finished response or the provider's raw
    // rows, depending on who wrote it. Normalise instead of demanding a shape,
    // otherwise a perfectly good capture is skipped and the page goes empty.
    const built = buildBasketballMatches(snapshot, { date: params.date, timezone, via: 'snapshot' });
    if (built.matches.length) {
      return {
        ...built,
        source_: 'snapshot',
        source: 'highlightly',
        snapshot_: snapshotInfo(snapshot) as SnapshotInfo,
      } as BasketballMatchesResult;
    }
  }

  throw upstreamFailure(server.data, relayFailure, 'Basketball scores are unavailable right now');
}

export interface BasketballLeaguesResult extends BasketballLeaguesResponse {
  source_: DataSource;
}

export async function fetchBasketballLeagues(
  params: { country?: string; season?: string; search?: string; limit?: number; offset?: number } = {},
): Promise<BasketballLeaguesResult> {
  const { limit = 100, offset = 0 } = params;
  const query = new URLSearchParams({ limit: String(limit), offset: String(offset) });
  if (params.country) query.set('country', params.country);
  if (params.season) query.set('season', params.season);
  if (params.search) query.set('search', params.search);

  const server = await fetchJson(`/api/basketball/leagues?${query}`, SERVER_TIMEOUT_MS);
  if (server.ok && Array.isArray(server.data?.leagues)) {
    return { ...(server.data as BasketballLeaguesResponse), source_: 'server' };
  }

  const relayParams: Record<string, string> = { limit: String(limit), offset: String(offset) };
  if (params.country) relayParams.country = params.country;
  if (params.season) relayParams.season = params.season;
  if (params.search) relayParams.search = params.search;

  let relayFailure: any = null;
  const relay = basketballRelayUrl('basketball-leagues', relayParams);
  if (relay) {
    const res = await fetchJson(relay, RELAY_TIMEOUT_MS, relayHeaders());
    if (!res.ok) relayFailure = { status: res.status, ...(res.data ?? {}) };
    if (res.ok && res.data) {
      const built = buildBasketballLeagues(res.data, { limit, offset, via: 'relay' });
      return { ...built, source_: 'relay' };
    }
  }

  const snapshot = await readSnapshotFile(
    env.VITE_SNAPSHOT_BASE,
    env.VITE_SNAPSHOT_REPO,
    env.VITE_SNAPSHOT_BRANCH,
    'basketball-leagues',
  );
  if (snapshot?.leagues?.length) {
    return { ...(snapshot as BasketballLeaguesResponse), source_: 'snapshot' };
  }

  throw upstreamFailure(server.data, relayFailure, 'Basketball leagues are unavailable right now');
}

export interface BasketballStandingsResult extends BasketballStandingsResponse {
  source_: DataSource;
}

export async function fetchBasketballStandings(
  leagueId: string,
  season: number | string,
): Promise<BasketballStandingsResult> {
  const server = await fetchJson(
    `/api/basketball/leagues/${encodeURIComponent(leagueId)}/standings?season=${encodeURIComponent(String(season))}`,
    SERVER_TIMEOUT_MS,
  );
  if (server.ok && Array.isArray(server.data?.groups)) {
    return { ...(server.data as BasketballStandingsResponse), source_: 'server' };
  }

  let relayFailure: any = null;
  const relay = basketballRelayUrl('basketball-standings', { leagueId, season: String(season) });
  if (relay) {
    const res = await fetchJson(relay, RELAY_TIMEOUT_MS, relayHeaders());
    if (!res.ok) relayFailure = { status: res.status, ...(res.data ?? {}) };
    if (res.ok && res.data) {
      const built = buildBasketballStandings(leagueId, String(season), res.data, { via: 'relay' });
      return { ...built, source_: 'relay' };
    }
  }

  const snapshot = await readSnapshotFile(
    env.VITE_SNAPSHOT_BASE,
    env.VITE_SNAPSHOT_REPO,
    env.VITE_SNAPSHOT_BRANCH,
    `basketball-standings-${leagueId}-${season}`,
  );
  if (snapshot?.groups?.length) {
    return { ...(snapshot as BasketballStandingsResponse), source_: 'snapshot' };
  }

  throw upstreamFailure(server.data, relayFailure, 'Basketball standings are unavailable right now');
}

export interface BasketballCountriesResult {
  countries: Array<{ code: string; name: string; logo?: string }>;
  source_: DataSource;
}

export async function fetchBasketballCountries(): Promise<BasketballCountriesResult> {
  const server = await fetchJson('/api/basketball/countries', SERVER_TIMEOUT_MS);
  if (server.ok && Array.isArray(server.data?.countries)) {
    return { countries: server.data.countries, source_: 'server' };
  }

  let relayFailure: any = null;
  const relay = basketballRelayUrl('basketball-countries');
  if (relay) {
    const res = await fetchJson(relay, RELAY_TIMEOUT_MS, relayHeaders());
    if (!res.ok) relayFailure = { status: res.status, ...(res.data ?? {}) };
    if (res.ok && res.data) {
      return { countries: mapBasketballCountries(res.data), source_: 'relay' };
    }
  }

  const snapshot = await readSnapshotFile(
    env.VITE_SNAPSHOT_BASE,
    env.VITE_SNAPSHOT_REPO,
    env.VITE_SNAPSHOT_BRANCH,
    'basketball-countries',
  );
  if (snapshot?.countries?.length) {
    return {
      countries: snapshot.countries,
      ...(snapshotInfo(snapshot) ? { snapshot_: snapshotInfo(snapshot) } : {}),
      source_: 'snapshot',
    };
  }

  throw upstreamFailure(server.data, relayFailure, 'Basketball countries are unavailable right now');
}

/* ---------------------- basketball match detail ---------------------- */

export interface BasketballMatchDetailResult extends BasketballMatchDetailResponse {
  source_: DataSource;
}

/**
 * One game in full: score, quarter breakdown, venue, predictions, box score.
 *
 * The provider splits this across `/matches/{id}` and `/statistics/{id}`, but
 * the server joins them, so the browser makes a single request.
 */
export async function fetchBasketballMatchDetail(
  matchId: string,
  timezone?: string,
): Promise<BasketballMatchDetailResult> {
  const query = timezone ? `?timezone=${encodeURIComponent(timezone)}` : '';
  const server = await fetchJson(`/api/basketball/matches/${encodeURIComponent(matchId)}${query}`, SERVER_TIMEOUT_MS);
  if (server.ok && server.data?.match) {
    return { ...(server.data as BasketballMatchDetailResponse), source_: 'server' };
  }

  let relayFailure: any = null;
  const relay = basketballRelayUrl('basketball-match', { matchId });
  if (relay) {
    const res = await fetchJson(relay, RELAY_TIMEOUT_MS, relayHeaders());
    if (!res.ok) relayFailure = { status: res.status, ...(res.data ?? {}) };
    if (res.ok && res.data) {
      const built = buildBasketballMatchDetail(matchId, res.data, { timezone, via: 'relay' });
      if (built) return { ...built, source_: 'relay' };
    }
  }

  const snapshot = await readSnapshotFile(
    env.VITE_SNAPSHOT_BASE,
    env.VITE_SNAPSHOT_REPO,
    env.VITE_SNAPSHOT_BRANCH,
    `basketball-match-${matchId}`,
  );
  if (snapshot) {
    // Rebuild through the same builder as the live path so a capture is
    // normalised exactly like a relay answer.
    const built = buildBasketballMatchDetail(matchId, snapshot, { timezone, via: 'snapshot' });
    if (built) return { ...carrySnapshotInfo(built, snapshot), source_: 'snapshot' };
  }

  throw upstreamFailure(server.data, relayFailure, 'Basketball match detail is unavailable right now');
}

export interface BasketballFormResult extends BasketballFormResponse {
  source_: DataSource;
}

/** Last five finished games for a team, newest last. */
export async function fetchBasketballForm(teamId: string, timezone?: string): Promise<BasketballFormResult> {
  const query = timezone ? `?timezone=${encodeURIComponent(timezone)}` : '';
  const server = await fetchJson(`/api/basketball/teams/${encodeURIComponent(teamId)}/form${query}`, SERVER_TIMEOUT_MS);
  if (server.ok && server.data && Array.isArray(server.data.games)) {
    return { ...(server.data as BasketballFormResponse), source_: 'server' };
  }

  let relayFailure: any = null;
  const relay = basketballRelayUrl('basketball-last-five', { teamId });
  if (relay) {
    const res = await fetchJson(relay, RELAY_TIMEOUT_MS, relayHeaders());
    if (!res.ok) relayFailure = { status: res.status, ...(res.data ?? {}) };
    if (res.ok && res.data) {
      return { ...buildBasketballForm(teamId, res.data, { timezone, via: 'relay' }), source_: 'relay' };
    }
  }

  const snapshot = await readSnapshotFile(
    env.VITE_SNAPSHOT_BASE,
    env.VITE_SNAPSHOT_REPO,
    env.VITE_SNAPSHOT_BRANCH,
    `basketball-form-${teamId}`,
  );
  if (snapshot?.games) {
    return { ...(snapshot as BasketballFormResponse), source_: 'snapshot' };
  }

  throw upstreamFailure(server.data, relayFailure, 'Recent form is unavailable right now');
}

export interface BasketballHeadToHeadResult extends BasketballHeadToHeadResponse {
  source_: DataSource;
}

export async function fetchBasketballHeadToHead(
  teamOne: string,
  teamTwo: string,
): Promise<BasketballHeadToHeadResult> {
  const query = `?teamOne=${encodeURIComponent(teamOne)}&teamTwo=${encodeURIComponent(teamTwo)}`;
  const server = await fetchJson(`/api/basketball/head-to-head${query}`, SERVER_TIMEOUT_MS);
  if (server.ok && server.data && Array.isArray(server.data.games)) {
    return { ...(server.data as BasketballHeadToHeadResponse), source_: 'server' };
  }

  let relayFailure: any = null;
  const relay = basketballRelayUrl('basketball-head-to-head', { teamOne, teamTwo });
  if (relay) {
    const res = await fetchJson(relay, RELAY_TIMEOUT_MS, relayHeaders());
    if (!res.ok) relayFailure = { status: res.status, ...(res.data ?? {}) };
    if (res.ok && res.data) {
      return { ...buildBasketballHeadToHead(teamOne, teamTwo, res.data, { via: 'relay' }), source_: 'relay' };
    }
  }

  const [a, b] = [teamOne, teamTwo].sort((x, y) => Number(x) - Number(y));
  const snapshot = await readSnapshotFile(
    env.VITE_SNAPSHOT_BASE,
    env.VITE_SNAPSHOT_REPO,
    env.VITE_SNAPSHOT_BRANCH,
    `basketball-h2h-${a}-${b}`,
  );
  if (snapshot?.games) {
    return { ...(snapshot as BasketballHeadToHeadResponse), source_: 'snapshot' };
  }

  throw upstreamFailure(server.data, relayFailure, 'Head to head is unavailable right now');
}

export interface BasketballTeamResult extends BasketballTeamResponse {
  source_: DataSource;
}

/** Season totals per league, split total/home/away. */
export async function fetchBasketballTeam(teamId: string, fromDate?: string): Promise<BasketballTeamResult> {
  const query = fromDate ? `?fromDate=${encodeURIComponent(fromDate)}` : '';
  const server = await fetchJson(`/api/basketball/teams/${encodeURIComponent(teamId)}/statistics${query}`, SERVER_TIMEOUT_MS);
  if (server.ok && server.data && Array.isArray(server.data.seasons)) {
    return { ...(server.data as BasketballTeamResponse), source_: 'server' };
  }

  let relayFailure: any = null;
  const relay = basketballRelayUrl('basketball-team-stats', fromDate ? { teamId, fromDate } : { teamId });
  if (relay) {
    const res = await fetchJson(relay, RELAY_TIMEOUT_MS, relayHeaders());
    if (!res.ok) relayFailure = { status: res.status, ...(res.data ?? {}) };
    if (res.ok && res.data) {
      const built = buildBasketballTeam(teamId, res.data, { via: 'relay' });
      return { ...built, source_: 'relay' };
    }
  }

  const snapshot = await readSnapshotFile(
    env.VITE_SNAPSHOT_BASE,
    env.VITE_SNAPSHOT_REPO,
    env.VITE_SNAPSHOT_BRANCH,
    `basketball-team-${teamId}`,
  );
  if (snapshot?.seasons?.length) {
    return { ...(snapshot as BasketballTeamResponse), source_: 'snapshot' };
  }

  throw upstreamFailure(server.data, relayFailure, 'Team statistics are unavailable right now');
}

/* ------------------------------------------------------------------ */
/* American football (NFL / NCAA FBS)                                  */
/* ------------------------------------------------------------------ */

export interface AmericanFootballMatchesResult extends AmericanFootballMatchesResponse {
  source_: DataSource;
}

/**
 * American football scoreboard for a date.
 *
 * Server first, then the American football relay, then a snapshot for that
 * specific date. An empty day is normal (no games on a Tuesday in June), so an
 * empty list is returned rather than thrown.
 */
export async function fetchAmericanFootballMatches(
  params: { date?: string; leagueType?: string; season?: string; timezone?: string } = {},
): Promise<AmericanFootballMatchesResult> {
  const query = new URLSearchParams();
  const timezone = params.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  if (params.date) query.set('date', params.date);
  query.set('timezone', timezone);
  if (params.leagueType) query.set('leagueType', params.leagueType);
  if (params.season) query.set('season', params.season);

  const server = await fetchJson(`/api/american-football/matches?${query}`, SERVER_TIMEOUT_MS);
  if (server.ok && Array.isArray(server.data?.matches)) {
    return { ...(server.data as AmericanFootballMatchesResponse), source_: 'server' };
  }

  const relayParams: Record<string, string> = { timezone };
  if (params.date) relayParams.date = params.date;
  if (params.leagueType) relayParams.leagueType = params.leagueType;
  if (params.season) relayParams.season = params.season;

  let relayFailure: any = null;
  const relay = americanFootballRelayUrl('af-matches', relayParams);
  if (relay) {
    const res = await fetchJson(relay, RELAY_TIMEOUT_MS, relayHeaders());
    if (!res.ok) relayFailure = { status: res.status, ...(res.data ?? {}) };
    if (res.ok && res.data) {
      // The relay returns the raw provider rows; normalise in one place.
      const built = buildAmericanFootballMatches(res.data, {
        date: params.date,
        timezone,
        via: 'relay',
      });
      return { ...built, source_: 'relay' };
    }
  }

  if (params.date) {
    const snapshot = await readSnapshotFile(
      env.VITE_SNAPSHOT_BASE,
      env.VITE_SNAPSHOT_REPO,
      env.VITE_SNAPSHOT_BRANCH,
      `american-football-matches-${params.date}`,
    );
    // Same as basketball: accept raw provider rows as well as a built payload.
    const built = buildAmericanFootballMatches(snapshot, { date: params.date, timezone, via: 'snapshot' });
    if (built.matches.length) {
      return {
        ...built,
        source_: 'snapshot',
        snapshot_: snapshotInfo(snapshot) as SnapshotInfo,
      } as AmericanFootballMatchesResult;
    }
  }

  throw upstreamFailure(server.data, relayFailure, 'NFL scores are unavailable right now');
}

export interface AmericanFootballStandingsResult extends AmericanFootballStandingsResponse {
  source_: DataSource;
}

/**
 * Standings for one league type, e.g. NFL. The provider returns one block per
 * conference; the builder groups them, so no client-side grouping is needed.
 */
export async function fetchAmericanFootballStandings(
  params: { leagueType?: string; season?: string | number; limit?: number } = {},
): Promise<AmericanFootballStandingsResult> {
  const leagueType = params.leagueType || 'NFL';
  const query = new URLSearchParams({ leagueType });
  if (params.season != null) query.set('season', String(params.season));
  if (params.limit) query.set('limit', String(params.limit));

  const server = await fetchJson(`/api/american-football/standings?${query}`, SERVER_TIMEOUT_MS);
  if (server.ok && Array.isArray(server.data?.groups)) {
    return { ...(server.data as AmericanFootballStandingsResponse), source_: 'server' };
  }

  const relayParams: Record<string, string> = { leagueType };
  if (params.season != null) relayParams.season = String(params.season);
  if (params.limit) relayParams.limit = String(params.limit);

  let relayFailure: any = null;
  const relay = americanFootballRelayUrl('af-standings', relayParams);
  if (relay) {
    const res = await fetchJson(relay, RELAY_TIMEOUT_MS, relayHeaders());
    if (!res.ok) relayFailure = { status: res.status, ...(res.data ?? {}) };
    if (res.ok && res.data) {
      const built = buildAmericanFootballStandings(res.data, {
        leagueType,
        season: params.season != null ? Number(params.season) : undefined,
        via: 'relay',
      });
      return { ...built, source_: 'relay' };
    }
  }

  const snapshot = await readSnapshotFile(
    env.VITE_SNAPSHOT_BASE,
    env.VITE_SNAPSHOT_REPO,
    env.VITE_SNAPSHOT_BRANCH,
    `american-football-standings-${leagueType}`,
  );
  if (snapshot?.groups?.length) {
    return { ...(snapshot as AmericanFootballStandingsResponse), source_: 'snapshot' };
  }

  throw upstreamFailure(server.data, relayFailure, 'NFL standings are unavailable right now');
}

/* ------------------------------------------------------------------ */
/* News (ESPN)                                                          */
/* ------------------------------------------------------------------ */

export interface NewsResult {
  articles: import('@shared/espn-news').NewsArticle[];
  feedId: string;
  header?: string;
  updatedAt: string;
  source_: DataSource;
  cached?: boolean;
}

/**
 * Sports news for one feed.
 *
 * ESPN does not send CORS headers, so the browser cannot call it directly: the
 * dev server proxies it at /api/news, and in production the Supabase relay
 * does. A snapshot is the last leg, same as every other feed on this site.
 */
export async function fetchNews(
  feedId: string,
  params: { limit?: number; refresh?: boolean } = {},
): Promise<NewsResult> {
  const limit = params.limit ?? 24;
  const query = new URLSearchParams({ feed: feedId, limit: String(limit) });
  if (params.refresh) query.set('refresh', '1');

  // A source that answered with an empty list is NOT a failure — the off-season
  // for a competition is a real answer. Remember the first empty answer so the
  // section can show "no stories right now" instead of an error, but keep
  // looking: another leg may hold a cached copy with stories in it.
  let emptyAnswer: NewsResult | null = null;
  const stashEmpty = (result: NewsResult) => {
    if (!emptyAnswer) emptyAnswer = result;
    return null;
  };

  const server = await fetchJson(`/api/news?${query}`, SERVER_TIMEOUT_MS);
  if (server.ok && Array.isArray(server.data?.articles)) {
    const result: NewsResult = {
      articles: server.data.articles,
      feedId: server.data.feed?.id ?? feedId,
      header: server.data.header,
      updatedAt: server.data.updatedAt ?? new Date().toISOString(),
      source_: 'server',
    };
    if (result.articles.length > 0) return result;
    stashEmpty(result);
  }

  let relayFailure: unknown = null;
  const relay = newsRelayUrl(feedId, { limit: String(limit) });
  if (relay) {
    const res = await fetchJson(relay, RELAY_TIMEOUT_MS, relayHeaders());
    if (!res.ok) relayFailure = { status: res.status, ...(res.data ?? {}) };
    if (res.ok && Array.isArray(res.data?.articles)) {
      const result: NewsResult = {
        articles: res.data.articles,
        feedId: res.data.feed?.id ?? feedId,
        header: res.data.header,
        updatedAt: res.data.updatedAt ?? new Date().toISOString(),
        source_: 'relay',
      };
      if (result.articles.length > 0) return result;
      stashEmpty(result);
    }
  }

  const snapshot = await readSnapshotFile(
    env.VITE_SNAPSHOT_BASE,
    env.VITE_SNAPSHOT_REPO,
    env.VITE_SNAPSHOT_BRANCH,
    `news-${feedId}`,
  );
  if (Array.isArray(snapshot?.articles)) {
    const result: NewsResult = {
      articles: snapshot.articles,
      feedId: snapshot.feed?.id ?? feedId,
      header: snapshot.header,
      updatedAt: snapshot.updatedAt ?? new Date().toISOString(),
      source_: 'snapshot',
      cached: true,
    };
    // A stale copy with stories is worth more than an empty one from today.
    if (result.articles.length > 0) return result;
    stashEmpty(result);
  }

  // Every leg answered, and every answer was "nothing published". Report that
  // as an empty feed rather than an error — the component knows how to render
  // it, and the previous code turned a normal off-season into "could not load".
  if (emptyAnswer) return emptyAnswer;

  throw upstreamFailure(server.data, relayFailure, 'Sports news is unavailable right now');
}
