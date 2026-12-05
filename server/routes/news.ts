import type { RequestHandler } from "express";
import type { NewsFeedResponse } from "../../shared/espn-news";
import { findEspnFeed, mapEspnNews } from "../../shared/espn-news";
import {
  createCache,
  fetchFromGithubSnapshot,
  fetchFromRelaySnapshot,
  publishToGithubSnapshot,
} from "../lib/highlightly-client";

/**
 * ESPN news proxy.
 *
 * ESPN's site API sends no CORS headers, so the browser cannot call it
 * directly: this route adds the hop. It also normalises the payload down to
 * just what the cards render — the raw response for a single league runs to
 * hundreds of kilobytes of images, categories and video metadata.
 *
 * Path: GET /api/news?feed=premier-league&limit=24
 *
 * Feeds are keyed by the ids in shared/espn-news.ts rather than by raw ESPN
 * paths, so a caller cannot turn this into an open proxy to arbitrary URLs.
 */

/**
 * ESPN's site API. Overridable so a restricted network can point this at a
 * mirror, and so the test harness can serve real fixtures over HTTP.
 */
const ESPN_BASE = (process.env.ESPN_API_BASE || "https://site.api.espn.com/apis/site/v2/sports").replace(/\/+$/, "");

// Editors publish a few stories an hour at most; five minutes is plenty fresh
// and keeps the request count against ESPN's public endpoint polite.
const newsCache = createCache<NewsFeedResponse>(5 * 60 * 1000);

/** ESPN's own upsert feed can be slow; give it less than the client waits. */
const ESPN_TIMEOUT_MS = 10_000;

async function fetchEspnNews(sport: string, league: string): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ESPN_TIMEOUT_MS);
  try {
    const res = await fetch(`${ESPN_BASE}/${sport}/${league}/news`, {
      headers: {
        // ESPN serves a lean payload without this, but sends the full desktop
        // one to unknown agents; identifying honestly keeps it consistent.
        accept: "application/json",
        "user-agent": "todayscores/1.0 (+https://todayscores.hyper.co.ke)",
      },
      signal: controller.signal,
    });
    if (!res.ok) {
      const detail = (await res.text()).slice(0, 200);
      throw new Error(`ESPN returned HTTP ${res.status}: ${detail}`);
    }
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

export const getNewsHandler: RequestHandler = async (req, res) => {
  const requested = String(req.query.feed ?? req.query.f ?? "").trim();
  const feed = findEspnFeed(requested) ?? findEspnFeed("premier-league");
  if (!feed) {
    return res.status(500).json({ error: "News feeds are not configured", code: "NO_FEEDS" });
  }

  const limit = Math.min(Math.max(Number.parseInt(String(req.query.limit ?? "24"), 10) || 24, 1), 40);
  const cacheKey = feed.id;

  const cached = newsCache.get(cacheKey);
  if (cached && String(req.query.refresh ?? "") !== "1") {
    return res.json({ ...cached, articles: cached.articles.slice(0, limit), cached: true });
  }

  try {
    const raw = await fetchEspnNews(feed.sport, feed.league);
    const payload = mapEspnNews(raw, feed);
    payload.articles = payload.articles.slice(0, limit);

    // An empty feed is a real answer (the off-season), so cache and return it
    // rather than treating it as a failure.
    newsCache.set(cacheKey, payload);
    // Mirror it so the section still has stories when ESPN is unreachable.
    void publishToGithubSnapshot(`news-${feed.id}`, payload);

    return res.json(payload);
  } catch (err) {
    const message = (err as Error)?.name === "AbortError"
      ? "ESPN took too long to respond"
      : (err as Error)?.message || "ESPN could not be reached";
    console.warn(`[news] ${feed.id}: ${message}`);

    // A snapshot from an earlier fetch beats an empty section.
    for (const read of [fetchFromRelaySnapshot, fetchFromGithubSnapshot]) {
      const snapshot = await read<NewsFeedResponse>(`news-${feed.id}`).catch(() => null);
      if (snapshot?.articles?.length) {
        return res.json({
          ...snapshot,
          articles: snapshot.articles.slice(0, limit),
          via: "snapshot",
          upstreamError: message,
        });
      }
    }

    return res.status(502).json({
      error: "Sports news is unavailable right now",
      detail: message,
      code: "NEWS_UNAVAILABLE",
    });
  }
};
