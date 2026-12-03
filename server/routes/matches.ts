import type { RequestHandler } from "express";
import type { LiveMatch, LiveMatchesResponse, SportsApiHealth } from "@shared/api";
import {
  LIVE_STATUSES,
  mapMatch,
  todayInTimezone,
  type HighlightlyMatch,
} from "../lib/highlightly";
import {
  createCache,
  describeUpstreamFailure,
  fetchFromGithubSnapshot,
  fetchFromRelaySnapshot,
  fetchViaRelay,
  highlightlyFetch,
  publishToGithubSnapshot,
} from "../lib/highlightly-client";

const cache = createCache<LiveMatch[]>(60_000); // provider refreshes once a minute

interface MatchesPayload {
  data?: HighlightlyMatch[];
  pagination?: { totalCount?: number; offset?: number; limit?: number };
  plan?: { tier?: string; message?: string };
}

function resolveQuery(req: { query: Record<string, unknown> }) {
  const date = typeof req.query.date === "string" ? req.query.date : todayInTimezone(getTimezone(req));
  const timezone = getTimezone(req);
  const limit = Math.min(Number.parseInt(String(req.query.limit ?? "100"), 10) || 100, 100);
  const includeUpcoming = String(req.query.includeUpcoming ?? "true") !== "false";
  return { date, timezone, limit, includeUpcoming };
}

function getTimezone(req: { query: Record<string, unknown> }): string {
  const tz = typeof req.query.timezone === "string" ? req.query.timezone : "";
  if (!tz) return "UTC";
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return tz;
  } catch {
    return "UTC";
  }
}

/**
 * GET /api/live-matches
 * Query: date=YYYY-MM-DD, timezone=IANA, includeUpcoming=true|false, refresh=1
 * Returns every match for the day with a normalised status so the UI can show
 * live scores, half-time and upcoming fixtures in one payload.
 */
export const getLiveMatchesHandler: RequestHandler = async (req, res) => {
  const { date, timezone, limit, includeUpcoming } = resolveQuery(req);
  const cacheKey = `${date}|${timezone}|${limit}|${includeUpcoming}`;
  const shouldRefresh = String(req.query.refresh ?? "") === "1";

  if (!shouldRefresh) {
    const cached = cache.get(cacheKey);
    if (cached) {
      return res.json(buildResponse(cached, date, timezone, true));
    }
  }

  const result = await highlightlyFetch<MatchesPayload>(
    `/football/matches?date=${encodeURIComponent(date)}&timezone=${encodeURIComponent(timezone)}&limit=${limit}`,
    { revalidateSeconds: 60 },
  );

  if (!result.ok || !result.data) {
    const failure = describeUpstreamFailure(result);
    console.error(`[LIVE MATCHES] upstream failure (${failure.code}): ${result.error}`);

    // Fallback 1: Supabase relay (normal egress, same normalised payload).
    const relay = await fetchViaRelay<LiveMatchesResponse>("live-matches", { timezone, date });
    if (relay?.data) {
      console.log(`[LIVE MATCHES] served via relay (${relay.data.count} matches, ${relay.data.liveCount} live)`);
      return res.json({ ...relay.data, cached: false, source_: "relay", serverError: failure.error });
    }

    // Fallback 2: the relay's public storage snapshot (fresh, no credentials).
    const relaySnapshot = await fetchFromRelaySnapshot<LiveMatchesResponse>("live-matches");
    if (relaySnapshot?.matches) {
      console.log(`[LIVE MATCHES] served via relay snapshot (${relaySnapshot.count} matches, ${relaySnapshot.liveCount} live)`);
      return res.json({ ...relaySnapshot, cached: true, source_: "snapshot", serverError: failure.error });
    }

    // Fallback 3: GitHub-hosted snapshot (works where only GitHub is allowed).
    const snapshot = await fetchFromGithubSnapshot<LiveMatchesResponse>("live-matches");
    if (snapshot) {
      console.log(`[LIVE MATCHES] served via github snapshot (${snapshot.count} matches)`);
      return res.json({ ...snapshot, cached: true, source_: "snapshot", serverError: failure.error });
    }

    return res.status(result.status === 429 ? 429 : 502).json(failure);
  }

  const all = (result.data.data || []).map((m) => mapMatch(m, timezone));
  const matches = includeUpcoming
    ? all
    : all.filter((m) => LIVE_STATUSES.includes(m.status) || m.status === "finished");

  // Live matches first, then upcoming, then finished.
  const order: Record<string, number> = { live: 0, halftime: 0, upcoming: 1, unknown: 2, postponed: 3, cancelled: 4, finished: 5 };
  matches.sort((a, b) => (order[a.status] ?? 9) - (order[b.status] ?? 9));

  cache.set(cacheKey, matches);

  const payload = buildResponse(matches, date, timezone, false);
  // Keep the GitHub mirror warm for environments that can only reach GitHub.
  void publishToGithubSnapshot("live-matches", payload);

  console.log(
    `[LIVE MATCHES] ${date} ${timezone}: ${matches.length}/${all.length} matches ` +
      `(${matches.filter((m) => m.status === "live" || m.status === "halftime").length} live)`,
  );

  return res.json(payload);
};

function buildResponse(matches: LiveMatch[], date: string, timezone: string, cached: boolean): LiveMatchesResponse {
  return {
    matches,
    count: matches.length,
    liveCount: matches.filter((m) => m.status === "live" || m.status === "halftime").length,
    date,
    timezone,
    updatedAt: new Date().toISOString(),
    source: "highlightly",
    cached,
  };
}

/**
 * GET /api/live-matches/health
 * Diagnostic endpoint: answers "is the API actually getting live events?".
 */
export const getLiveMatchesHealthHandler: RequestHandler = async (req, res) => {
  const timezone = getTimezone(req);
  const date = todayInTimezone(timezone);
  const result = await highlightlyFetch<MatchesPayload>(
    `/football/matches?date=${encodeURIComponent(date)}&timezone=${encodeURIComponent(timezone)}&limit=100`,
    { timeoutMs: 8_000 },
  );

  const apiKeyConfigured = Boolean(process.env.SPORTS_API_KEY?.trim());

  if (!result.ok || !result.data) {
    const failure = describeUpstreamFailure(result);

    // Report the relay's view first: it is the path that actually works from
    // restricted networks.
    const relay = await fetchViaRelay<SportsApiHealth>("health", { timezone });
    if (relay?.data) {
      return res.json({
        ...relay.data,
        via: "relay",
        directError: failure.error,
        directCode: failure.code,
      });
    }

    // Then the snapshot mirrors, which need no sports-network access.
    const snapshot =
      (await fetchFromRelaySnapshot<LiveMatchesResponse>("live-matches")) ||
      (await fetchFromGithubSnapshot<LiveMatchesResponse>("live-matches"));
    if (snapshot) {
      const liveStates: Record<string, number> = {};
      for (const m of snapshot.matches || []) {
        liveStates[m.state] = (liveStates[m.state] || 0) + 1;
      }
      return res.json({
        ok: true,
        apiKeyConfigured,
        upstreamStatus: null,
        upstreamReachable: false,
        responseMs: null,
        checkedAt: new Date().toISOString(),
        date: snapshot.date || date,
        via: "snapshot",
        matchesToday: snapshot.count ?? snapshot.matches?.length ?? 0,
        liveMatches: snapshot.liveCount ?? 0,
        liveStates,
        error: `Live data served from the GitHub snapshot mirror (${failure.error})`,
        hint: "Direct and relay paths are blocked from this host; matches come from the last mirrored snapshot and can be up to a few hours old.",
        directError: failure.error,
        directCode: failure.code,
      });
    }

    const health: SportsApiHealth = {
      ok: false,
      apiKeyConfigured,
      upstreamStatus: result.status || null,
      upstreamReachable: !result.unreachable,
      responseMs: result.ms,
      checkedAt: new Date().toISOString(),
      date,
      via: "server",
      matchesToday: null,
      liveMatches: null,
      liveStates: {},
      error: failure.error,
      hint: failure.hint,
    };
    return res.status(503).json(health);
  }

  const matches = (result.data.data || []).map((m) => mapMatch(m, timezone));
  const liveStates: Record<string, number> = {};
  for (const m of matches) {
    liveStates[m.state] = (liveStates[m.state] || 0) + 1;
  }
  const liveCount = matches.filter((m) => m.status === "live" || m.status === "halftime").length;

  const health: SportsApiHealth = {
    ok: true,
    apiKeyConfigured,
    upstreamStatus: result.status,
    upstreamReachable: true,
    responseMs: result.ms,
    checkedAt: new Date().toISOString(),
    date,
    via: "server",
    matchesToday: matches.length,
    liveMatches: liveCount,
    liveStates,
  };
  return res.json(health);
};
