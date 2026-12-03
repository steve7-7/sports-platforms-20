import type { RequestHandler } from "express";
import type { LineupsResponse } from "../../shared/sports-core";
import { buildLineupsResponse, extractLineupsPayload } from "../../shared/sports-core";
import {
  createCache,
  describeUpstreamFailure,
  fetchFromGithubSnapshot,
  fetchFromRelaySnapshot,
  fetchViaRelay,
  highlightlyFetch,
  publishToGithubSnapshot,
} from "../lib/highlightly-client";

// Provider refreshes lineups every 15 minutes; cache slightly below that so a
// confirmed XI appears promptly without hammering the API.
const lineupsCache = createCache<LineupsResponse>(10 * 60 * 1000);

function numericId(id: string | string[] | undefined): string | null {
  const value = String(id ?? "");
  return /^\d+$/.test(value) ? value : null;
}

export const getMatchLineupsHandler: RequestHandler = async (req, res) => {
  const matchId = numericId(req.params.matchId);
  if (!matchId) {
    return res.status(400).json({
      error: "matchId must be numeric (Highlightly match id, e.g. 1405583017)",
      code: "BAD_REQUEST",
    });
  }

  const cacheKey = matchId;
  if (String(req.query.refresh ?? "") !== "1") {
    const cached = lineupsCache.get(cacheKey);
    if (cached) return res.json({ ...cached, cached: true });
  }

  const failures: string[] = [];

  // 1. Provider lineups (authoritative: formations + benches).
  const direct = await highlightlyFetch<unknown>(`/football/lineups/${matchId}`, {
    revalidateSeconds: 600,
  });
  if (direct.ok && direct.data) {
    const payload = extractLineupsPayload(direct.data);
    if (payload) {
      const response = buildLineupsResponse(matchId, payload, { via: "server" });
      void publishLineups(matchId, payload);
      lineupsCache.set(cacheKey, response);
      return res.json(response);
    }
  } else {
    failures.push(describeUpstreamFailure(direct).error);
  }

  // 2. Relay equivalent (runs on Supabase's network).
  const relay = await fetchViaRelay<unknown>("lineups", { matchId });
  if (relay?.data) {
    const payload = extractLineupsPayload(relay.data);
    if (payload) {
      const response = buildLineupsResponse(matchId, payload, { via: "relay" });
      void publishLineups(matchId, payload);
      lineupsCache.set(cacheKey, response);
      return res.json(response);
    }
  }

  // 3. Snapshot mirrors written by an earlier successful read.
  for (const via of ["relay-snapshot", "github-snapshot"] as const) {
    const snapshot =
      via === "relay-snapshot"
        ? await fetchFromRelaySnapshot<unknown>(`lineups-${matchId}`)
        : await fetchFromGithubSnapshot<unknown>(`lineups-${matchId}`);
    const payload = extractLineupsPayload(snapshot);
    if (payload) {
      const response = buildLineupsResponse(matchId, payload, { via });
      lineupsCache.set(cacheKey, response);
      return res.json(response);
    }
  }

  return res.status(502).json({
    error: failures[0] || `Lineups for match ${matchId} are not published yet`,
    hint: "Lineups appear from about 40 minutes before kick-off. This endpoint also needs the provider, relay or a snapshot to be reachable.",
    code: "LINEUPS_UNAVAILABLE",
  });
};

/**
 * Mirror a lineups payload to the GitHub snapshot branch so networks that can
 * only reach GitHub still get formations. Called after a successful read.
 */
export async function publishLineups(matchId: string, payload: unknown): Promise<void> {
  try {
    await publishToGithubSnapshot(`lineups-${matchId}`, payload);
  } catch {
    /* best effort */
  }
}
