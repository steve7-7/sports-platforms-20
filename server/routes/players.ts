import type { RequestHandler } from "express";
import type { PlayerResponse, PlayerSearchResponse } from "../../shared/sports-core";
import { buildPlayerResponse, parsePlayerSearch } from "../../shared/sports-core";
import {
  createCache,
  describeUpstreamFailure,
  fetchFromGithubSnapshot,
  fetchFromRelaySnapshot,
  fetchViaRelay,
  highlightlyFetch,
  publishToGithubSnapshot,
} from "../lib/highlightly-client";

// Provider refreshes player search every 15 minutes and player detail daily.
const searchCache = createCache<PlayerSearchResponse>(15 * 60 * 1000);
const playerCache = createCache<PlayerResponse>(6 * 60 * 60 * 1000);

/**
 * Route params reach the upstream path, so they are validated here rather than
 * trusted: ids must be numeric and names are length-capped.
 */
function numericId(id: string | string[] | undefined): string | null {
  const value = String(id ?? "").trim();
  return /^\d+$/.test(value) ? value : null;
}

/**
 * GET /api/players?name=<query>
 * Resolve a player name to provider ids. This is the only entry point that
 * turns a name into an id; everything else is addressed by id.
 */
export const getPlayerSearchHandler: RequestHandler = async (req, res) => {
  const query = String(req.query.name ?? "").trim().slice(0, 100);
  const limit = Math.min(Math.max(Number.parseInt(String(req.query.limit ?? "25"), 10) || 25, 1), 100);

  // An empty query would pull the provider's whole player table for no reason.
  if (!query) {
    return res.status(400).json({
      error: "A name is required to search players",
      hint: "Pass ?name=<player name>.",
      code: "BAD_REQUEST",
    });
  }

  const cacheKey = `${query.toLowerCase()}|${limit}`;
  if (String(req.query.refresh ?? "") !== "1") {
    const cached = searchCache.get(cacheKey);
    if (cached) return res.json({ ...cached, cached: true });
  }

  const failures: string[] = [];

  // 1. Provider.
  const direct = await highlightlyFetch<unknown>(
    `/football/players?name=${encodeURIComponent(query)}&limit=${limit}`,
    { revalidateSeconds: 900 },
  );
  if (direct.ok && direct.data) {
    const payload = { ...parsePlayerSearch(direct.data, query), via: "server" as const };
    if (payload.players.length) {
      searchCache.set(cacheKey, payload);
      return res.json(payload);
    }
  } else {
    failures.push(describeUpstreamFailure(direct).error);
  }

  // 2. Relay.
  const relay = await fetchViaRelay<unknown>("players", { name: query, limit: String(limit) });
  if (relay?.data) {
    const payload = { ...parsePlayerSearch(relay.data, query), via: "relay" as const };
    if (payload.players.length) {
      searchCache.set(cacheKey, payload);
      return res.json(payload);
    }
  }

  return res.status(502).json({
    error: failures[0] || `No players matched "${query}"`,
    hint: "Player search is a live lookup; if the provider quota is exhausted, try again after it resets.",
    code: "PLAYER_SEARCH_UNAVAILABLE",
  });
};

/**
 * GET /api/players/:playerId
 * Profile, season statistics, career totals, transfer history and market value.
 *
 * Chain: provider (summary + statistics) -> relay -> relay snapshot -> GitHub snapshot.
 * The summary and statistics come from two provider routes; both are fetched
 * and merged so the page only makes one request.
 */
/**
 * A snapshot may hold either an already-built PlayerResponse (what this route
 * mirrors) or the raw {summary, statistics} pair. Accept both, otherwise the
 * snapshot leg silently returns nothing.
 */
function payloadFromSnapshot(snapshot: unknown, via: string): PlayerResponse | null {
  if (!snapshot || typeof snapshot !== "object") return null;
  const obj = snapshot as Record<string, unknown>;
  if (obj.id != null && (Array.isArray(obj.seasons) || Array.isArray(obj.transfers))) {
    return { ...(obj as unknown as PlayerResponse), via };
  }
  return buildPlayerResponse(
    String(obj.playerId ?? ""),
    obj.summary ?? null,
    obj.statistics ?? null,
    { via },
  );
}

export const getPlayerHandler: RequestHandler = async (req, res) => {
  const playerId = numericId(req.params.playerId);
  if (!playerId) {
    return res.status(400).json({
      error: "playerId must be numeric (Highlightly player id, e.g. 33481)",
      code: "BAD_REQUEST",
    });
  }

  const cacheKey = playerId;
  if (String(req.query.refresh ?? "") !== "1") {
    const cached = playerCache.get(cacheKey);
    if (cached) return res.json({ ...cached, cached: true });
  }

  const failures: string[] = [];

  // 1. Provider: summary and statistics in parallel; either alone is useful.
  const [summary, stats] = await Promise.all([
    highlightlyFetch<unknown>(`/football/players/${playerId}`, { revalidateSeconds: 86_400 }),
    highlightlyFetch<unknown>(`/football/players/${playerId}/statistics`, { revalidateSeconds: 86_400 }),
  ]);

  if (summary.ok || stats.ok) {
    const payload = buildPlayerResponse(playerId, summary.ok ? summary.data : null, stats.ok ? stats.data : null, {
      via: "server",
    });
    if (payload) {
      playerCache.set(cacheKey, payload);
      // Mirror the raw rows so the snapshot fallbacks can serve this player later.
      void publishToGithubSnapshot(`player-${playerId}`, payload).catch(() => {
        /* best effort */
      });
      return res.json(payload);
    }
  }
  if (!summary.ok) failures.push(describeUpstreamFailure(summary).error);

  // 2. Relay.
  const relay = await fetchViaRelay<unknown>("player", { playerId });
  if (relay?.data) {
    const body = relay.data as { summary?: unknown; statistics?: unknown } | null;
    const payload = buildPlayerResponse(playerId, body?.summary ?? null, body?.statistics ?? null, {
      via: "relay",
    });
    if (payload) {
      playerCache.set(cacheKey, payload);
      return res.json(payload);
    }
  }

  // 3. Snapshot mirrors.
  for (const via of ["relay-snapshot", "github-snapshot"] as const) {
    const snapshot =
      via === "relay-snapshot"
        ? await fetchFromRelaySnapshot<unknown>(`player-${playerId}`)
        : await fetchFromGithubSnapshot<unknown>(`player-${playerId}`);
    const payload = payloadFromSnapshot(snapshot, via);
    if (payload) {
      playerCache.set(cacheKey, payload);
      return res.json(payload);
    }
  }

  return res.status(502).json({
    error: failures[0] || `Player ${playerId} could not be loaded`,
    hint: "Player detail refreshes once a day; if the provider quota is exhausted, try again after it resets.",
    code: "PLAYER_UNAVAILABLE",
  });
};
