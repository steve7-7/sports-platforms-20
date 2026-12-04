import type { RequestHandler } from "express";
import type { MatchDetailResponse, MatchEvent } from "../../shared/sports-core";
import {
  buildDetailFromRecord,
  buildMatchDetail,
  summariseEvents,
  extractEvents,
  extractMatchRecord,
  safeTimezone,
  todayInTimezone,
  type HighlightlyMatchesPayload,
} from "../../shared/sports-core";
import {
  createCache,
  describeUpstreamFailure,
  fetchFromGithubSnapshot,
  fetchFromRelaySnapshot,
  fetchViaRelay,
  publishToGithubSnapshot,
  highlightlyFetch,
} from "../lib/highlightly-client";

const detailCache = createCache<MatchDetailResponse>(20_000); // events refresh once a minute
const listCache = createCache<HighlightlyMatchesPayload>(120_000);

function numericId(id: string | string[] | undefined): string | null {
  const value = String(id ?? "");
  return /^\d+$/.test(value) ? value : null;
}

function invalidIdResponse(res: Parameters<RequestHandler>[1]) {
  return res.status(400).json({
    error: "matchId must be numeric (Highlightly match id, e.g. 1405583017)",
    code: "BAD_REQUEST",
  });
}

type UpstreamMatchArray = unknown[];

/**
 * Find a match record by id in today's (or a given date's) match list.
 * Used when the detail endpoint is unavailable through the current path.
 */
async function findMatchInList(matchId: string, date: string, timezone: string) {
  const cacheKey = `${date}|${timezone}`;
  let payload = listCache.get(cacheKey);

  if (!payload) {
    const direct = await highlightlyFetch<HighlightlyMatchesPayload>(
      `/football/matches?date=${encodeURIComponent(date)}&timezone=${encodeURIComponent(timezone)}&limit=100`,
    );
    if (direct.ok && direct.data) {
      payload = direct.data;
    } else {
      const relay = await fetchViaRelay<HighlightlyMatchesPayload>("live-matches", { date, timezone });
      if (relay?.data) payload = relay.data as unknown as HighlightlyMatchesPayload;
    }
    if (payload) listCache.set(cacheKey, payload);
  }

  const record = (payload?.data || []).find((m) => String(m.id) === matchId);
  return record ?? null;
}

/** Fetch the raw event feed for a match from provider -> relay -> snapshot. */
async function fetchEventFeed(matchId: string, timezone: string): Promise<{ events: MatchEvent[]; summary: MatchDetailResponse["summary"]; via: string } | null> {
  const normalise = (raw: unknown[]) => {
    const payload = buildMatchDetail(
      { id: matchId, events: raw as never, state: { description: "In progress" } },
      { timezone },
    );
    return { events: payload.events, summary: payload.summary };
  };

  const direct = await highlightlyFetch<unknown>(`/football/events/${matchId}`);
  if (direct.ok && direct.data) {
    const raw = extractEvents(direct.data);
    if (raw.length) return { ...normalise(raw), via: "server-events" };
  }

  const relay = await fetchViaRelay<{ events?: MatchEvent[] }>("events", { matchId, timezone });
  // No events yet is still a live answer; a snapshot must not replace it.
  if (relay?.data && Array.isArray(relay.data.events)) {
    // The relay already returns normalised events.
    const payload = buildMatchDetail({ id: matchId, state: { description: "In progress" } }, { timezone });
    return {
      events: relay.data.events,
      summary: (relay.data as { summary?: MatchDetailResponse["summary"] }).summary || payload.summary,
      via: "relay-events",
    };
  }

  const snapshot =
    (await fetchFromRelaySnapshot<{ events?: MatchEvent[] }>(`events-${matchId}`)) ||
    (await fetchFromGithubSnapshot<{ events?: MatchEvent[] }>(`events-${matchId}`));
  if (snapshot?.events && snapshot.events.length) {
    const payload = buildMatchDetail({ id: matchId, state: { description: "In progress" } }, { timezone });
    return {
      events: snapshot.events,
      summary: (snapshot as { summary?: MatchDetailResponse["summary"] }).summary || summariseEvents(snapshot.events),
      via: "snapshot-events",
    };
  }

  return null;
}

/**
 * Mirror the event feed to the GitHub snapshot branch so networks that can only
 * reach GitHub still get a timeline. Best effort; needs GITHUB_TOKEN.
 */
async function publishEventFeed(matchId: string, events: unknown[], summary: unknown) {
  try {
    await publishToGithubSnapshot(`events-${matchId}`, { matchId, events, summary, updatedAt: new Date().toISOString() });
  } catch {
    /* mirror is best effort */
  }
}

/**
 * GET /api/matches/:matchId
 * Full match detail plus the live event feed (goals, assists, cards,
 * substitutions, VAR decisions, penalties, injury-time events).
 *
 * Chain: provider detail -> relay detail -> provider list lookup ->
 * relay list lookup -> GitHub snapshot of the match.
 */
export const getMatchDetailHandler: RequestHandler = async (req, res) => {
  const matchId = numericId(req.params.matchId);
  if (!matchId) return invalidIdResponse(res);

  const timezone = safeTimezone(typeof req.query.timezone === "string" ? req.query.timezone : "UTC");
  const date =
    typeof req.query.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(req.query.date)
      ? req.query.date
      : todayInTimezone(timezone);
  const cacheKey = `${matchId}|${timezone}|${date}`;

  if (String(req.query.refresh ?? "") !== "1") {
    const cached = detailCache.get(cacheKey);
    if (cached) return res.json({ ...cached, cached: true });
  }

  const failures: string[] = [];

  // 1. Provider match detail (includes events + statistics for popular leagues).
  const detail = await highlightlyFetch<UpstreamMatchArray | { data?: unknown }>(
    `/football/matches/${matchId}`,
  );
  if (detail.ok && detail.data) {
    const record = extractMatchRecord(detail.data);
    if (record) {
      const payload = buildMatchDetail(record, { timezone, via: "server" });
      if (!payload.events.length) {
        const feed = await fetchEventFeed(matchId, timezone);
        if (feed?.events.length) {
          const enriched = { ...payload, ...feed, via: feed.via };
          void publishEventFeed(matchId, enriched.events, enriched.summary);
          detailCache.set(cacheKey, enriched);
          return res.json(enriched);
        }
      }
      detailCache.set(cacheKey, payload);
      return res.json(payload);
    }
  } else {
    failures.push(describeUpstreamFailure(detail).error);
  }

  // 2. Relay equivalent.
  const relayDetail = await fetchViaRelay<unknown>("match", { matchId, timezone });
  if (relayDetail?.data) {
    const record = extractMatchRecord(relayDetail.data);
    if (record) {
      const payload = buildMatchDetail(record, { timezone, via: "relay" });
      detailCache.set(cacheKey, payload);
      return res.json(payload);
    }
  }

  // 3. Provider day list (list payload has score/state even when detail is not reachable).
  const listed = await findMatchInList(matchId, date, timezone);
  const listedPayload = buildDetailFromRecord(listed, { timezone, via: "server-list" });
  if (listedPayload) {
    // The day list has no events, so ask the event feed before giving up on them.
    if (!listedPayload.events.length) {
      const feed = await fetchEventFeed(matchId, timezone);
      if (feed?.events.length) {
        const enriched = { ...listedPayload, ...feed, via: feed.via };
        void publishEventFeed(matchId, enriched.events, enriched.summary);
        detailCache.set(cacheKey, enriched);
        return res.json(enriched);
      }
    }
    detailCache.set(cacheKey, listedPayload);
    return res.json(listedPayload);
  }

  // 4. Snapshot mirrors.
  const snapshot =
    (await fetchFromRelaySnapshot<{ matches?: unknown[] }>("live-matches")) ||
    (await fetchFromGithubSnapshot<{ matches?: unknown[] }>("live-matches"));
  const snapMatch = snapshot?.matches?.find((m) => String((m as { id?: unknown }).id) === matchId);
  const snapPayload = buildDetailFromRecord(snapMatch, { timezone, via: "snapshot" });
  if (snapPayload) {
    if (!snapPayload.events.length) {
      const feed = await fetchEventFeed(matchId, timezone);
      if (feed?.events.length) {
        const enriched = { ...snapPayload, ...feed, via: feed.via };
        void publishEventFeed(matchId, enriched.events, enriched.summary);
        detailCache.set(cacheKey, enriched);
        return res.json(enriched);
      }
    }
    detailCache.set(cacheKey, snapPayload);
    return res.json(snapPayload);
  }

  return res.status(502).json({
    error: failures[0] || `Match ${matchId} could not be loaded from any data path`,
    hint: "The provider, relay and snapshot mirrors all failed for this match. It may not be in today's list; pass ?date=YYYY-MM-DD for a past fixture.",
    code: "MATCH_UNAVAILABLE",
  });
};

/**
 * GET /api/matches/:matchId/events
 * The event feed only (lighter payload for polling timelines).
 */
export const getMatchEventsHandler: RequestHandler = async (req, res) => {
  const matchId = numericId(req.params.matchId);
  if (!matchId) return invalidIdResponse(res);

  const timezone = safeTimezone(typeof req.query.timezone === "string" ? req.query.timezone : "UTC");

  // Dedicated events endpoint first; it is the most focused feed.
  const eventsRes = await highlightlyFetch<unknown>(`/football/events/${matchId}`);
  if (eventsRes.ok && eventsRes.data) {
    const rawEvents = extractEvents(eventsRes.data);
    if (rawEvents.length > 0) {
      const record = extractMatchRecord(eventsRes.data);
      if (record) {
        const payload = buildMatchDetail(record, { timezone, via: "server-events" });
        return res.json({ matchId, events: payload.events, summary: payload.summary, updatedAt: payload.updatedAt, via: payload.via });
      }
      // Events without a match record: normalise against an unknown pairing.
      const placeholder = buildMatchDetail(
        { id: matchId, events: rawEvents, state: { description: "In progress" } },
        { timezone, via: "server-events" },
      );
      return res.json({ matchId, events: placeholder.events, summary: placeholder.summary, updatedAt: placeholder.updatedAt, via: placeholder.via });
    }
  }

  // Fall back to the full detail chain.
  const relayEvents = await fetchViaRelay<unknown>("events", { matchId, timezone });
  if (relayEvents?.data) {
    const rawEvents = extractEvents(relayEvents.data);
    const record = extractMatchRecord(relayEvents.data);
    if (record || rawEvents.length) {
      const payload = buildMatchDetail(
        record || { id: matchId, events: rawEvents, state: { description: "In progress" } },
        { timezone, via: "relay-events" },
      );
      return res.json({ matchId, events: payload.events, summary: payload.summary, updatedAt: payload.updatedAt, via: payload.via });
    }
  }

  // Last resort: detail handler logic (works through list + snapshots).
  const detail = await highlightlyFetch<unknown>(`/football/matches/${matchId}`);
  if (detail.ok && detail.data) {
    const record = extractMatchRecord(detail.data);
    if (record) {
      const payload = buildMatchDetail(record, { timezone, via: "server" });
      return res.json({ matchId, events: payload.events, summary: payload.summary, updatedAt: payload.updatedAt, via: payload.via });
    }
  }

  // Snapshot legs: per-match event mirror first, then the day mirror (no events,
  // but it still proves the fixture exists so the UI can render an empty state).
  const eventSnapshot =
    (await fetchFromRelaySnapshot<{ events?: unknown[] }>(`events-${matchId}`)) ||
    (await fetchFromGithubSnapshot<{ events?: unknown[] }>(`events-${matchId}`));
  if (eventSnapshot?.events) {
    const payload = buildMatchDetail(
      { id: matchId, events: eventSnapshot.events as never, state: { description: "In progress" } },
      { timezone, via: "snapshot-events" },
    );
    return res.json({ matchId, events: payload.events, summary: payload.summary, updatedAt: payload.updatedAt, via: payload.via });
  }

  const daySnapshot =
    (await fetchFromRelaySnapshot<{ matches?: unknown[] }>("live-matches")) ||
    (await fetchFromGithubSnapshot<{ matches?: unknown[] }>("live-matches"));
  const snapMatch = daySnapshot?.matches?.find((m) => String((m as { id?: unknown }).id) === matchId);
  if (snapMatch) {
    const payload = buildDetailFromRecord(snapMatch, { timezone, via: "snapshot" });
    if (payload) {
      return res.json({ matchId, events: payload.events, summary: payload.summary, updatedAt: payload.updatedAt, via: payload.via });
    }
  }

  return res.status(502).json({
    error: `Event feed for match ${matchId} is unavailable right now`,
    hint: "Neither the provider events endpoint nor the relay could be reached for this match.",
    code: "EVENTS_UNAVAILABLE",
  });
};
