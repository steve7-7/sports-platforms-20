import { SPORTS_API_BASE_URL } from "./highlightly";

type RelayResult<T> = { data: T; via: string } | null;

export interface UpstreamResult<T> {
  ok: boolean;
  status: number;
  data?: T;
  error?: string;
  /** True when the request never reached the API (DNS/TLS/timeout/firewall). */
  unreachable: boolean;
  ms: number;
}

const DEFAULT_TIMEOUT_MS = 12_000;

/**
 * Call the Highlightly API.
 *
 * Docs: https://highlightly.net/football-api/documentation/getting-started/authentication/
 * - `x-rapidapi-key` is always required.
 * - `x-rapidapi-host` is only required when going through RapidAPI. It is set
 *   from SPORTS_API_HOST when provided so the same code works for either
 *   the Highlightly host or the RapidAPI gateway.
 */
export async function highlightlyFetch<T = unknown>(
  path: string,
  { timeoutMs = DEFAULT_TIMEOUT_MS, revalidateSeconds }: { timeoutMs?: number; revalidateSeconds?: number } = {},
): Promise<UpstreamResult<T>> {
  const apiKey = process.env.SPORTS_API_KEY?.trim();
  const started = Date.now();

  if (!apiKey) {
    return {
      ok: false,
      status: 0,
      error: "SPORTS_API_KEY is not configured",
      unreachable: false,
      ms: 0,
    };
  }

  const headers: Record<string, string> = {
    "x-rapidapi-key": apiKey,
    accept: "application/json",
  };
  if (process.env.SPORTS_API_HOST) headers["x-rapidapi-host"] = process.env.SPORTS_API_HOST;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(`${SPORTS_API_BASE_URL}${path}`, {
      headers,
      signal: controller.signal,
      // Let the platform cache responses where supported (Vercel/edge).
      ...(revalidateSeconds ? { next: { revalidate: revalidateSeconds } } : {}),
    } as RequestInit);

    const ms = Date.now() - started;

    if (!res.ok) {
      let detail = "";
      try {
        const body = await res.text();
        detail = body.slice(0, 300);
      } catch {
        /* ignore */
      }
      return {
        ok: false,
        status: res.status,
        error: `Sports API returned HTTP ${res.status}${detail ? `: ${detail}` : ""}`,
        unreachable: false,
        ms,
      };
    }

    const data = (await res.json()) as T;
    return { ok: true, status: res.status, data, unreachable: false, ms };
  } catch (err) {
    const ms = Date.now() - started;
    const cause = (err as { cause?: { code?: string; message?: string } })?.cause;
    const code = cause?.code || (err as Error)?.name;
    const message =
      code === "AbortError"
        ? `Sports API timed out after ${timeoutMs}ms`
        : `Could not reach the sports API (${code || "network error"})`;
    return { ok: false, status: 0, error: message, unreachable: true, ms };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Last-resort relay: when this server cannot open an outbound connection to the
 * sports API (locked-down sandbox, corporate firewall, CI runner), fetch the
 * same payload from the Supabase Edge Function relay, which runs on a network
 * with normal egress. Configured with SUPABASE_RELAY_URL + SUPABASE_ANON_KEY.
 */
export async function fetchViaRelay<T>(
  route: string,
  params: Record<string, string> = {},
  { timeoutMs = 15_000 }: { timeoutMs?: number } = {},
): Promise<RelayResult<T>> {
  const base = (process.env.SUPABASE_RELAY_URL || process.env.VITE_SUPABASE_URL || "").replace(/\/+$/, "");
  // Match detail + event feeds live in their own function so the live-scores
  // relay stays untouched; they are also the only legs that expose events.
  const dedicated = route === "match" || route === "events";
  // Statistics + box scores live in their own function so the verified match and
  // lineup relays are never redeployed just to ship a new feed.
  const statsRoute = route === "statistics" || route === "box-score";
  // Momentum's inputs (recent form, head-to-head) live in their own function
  // for the same reason; `sports-relay` only knows the live-scores paths.
  const momentumRoute = route === "last-five-games" || route === "head-2-head";
  // Player search and detail live together; both are addressed by id or name
  // and neither belongs in the live-scores relay.
  const playersRoute = route === "players" || route === "player";
  // Basketball feeds all live in one dedicated function, keyed by route.
  const basketballRoute = route.startsWith("basketball-");
  // American football mirrors that arrangement under its own namespace.
  const americanFootballRoute = route.startsWith("af-");
  const fn = dedicated
    ? process.env.SUPABASE_MATCH_RELAY_FUNCTION || process.env.VITE_SUPABASE_MATCH_RELAY || "sports-match"
    : statsRoute
      ? process.env.SUPABASE_STATS_RELAY_FUNCTION || "sports-stats-v2"
      : momentumRoute
        ? process.env.SUPABASE_MOMENTUM_RELAY_FUNCTION || "sports-momentum"
        : basketballRoute
          ? process.env.SUPABASE_BASKETBALL_RELAY_FUNCTION || "sports-basketball"
          : americanFootballRoute
            ? process.env.SUPABASE_AF_RELAY_FUNCTION || "sports-american-football"
          : playersRoute
            ? process.env.SUPABASE_PLAYERS_RELAY_FUNCTION || "sports-players"
            : process.env.SUPABASE_RELAY_FUNCTION || process.env.VITE_SUPABASE_RELAY || "sports-relay";
  if (!base) return null;

  const anon = process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || "";
  const search = new URLSearchParams(params);
  if (dedicated) {
    if (route === "events") search.set("route", "events");
  } else if (statsRoute) {
    if (route === "box-score") search.set("route", "box-score");
  } else if (momentumRoute || playersRoute || basketballRoute || americanFootballRoute) {
    search.set("route", route);
  } else {
    search.set("path", route.replace(/^\/+/, ""));
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${base}/functions/v1/${fn}?${search.toString()}`, {
      headers: {
        accept: "application/json",
        ...(anon ? { apikey: anon, authorization: `Bearer ${anon}` } : {}),
      },
      signal: controller.signal,
    });
    if (!res.ok) return null;
    const data = (await res.json()) as T;
    return { data, via: "relay" };
  } catch (err) {
    console.warn(`[RELAY] ${route} failed: ${(err as Error)?.message || err}`);
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/** Turn an upstream failure into a safe client-facing payload. */
export function describeUpstreamFailure(result: UpstreamResult<unknown>): {
  error: string;
  hint: string;
  code: string;
  upstreamStatus?: number;
} {
  if (!result.unreachable) {
    if (result.status === 401 || result.status === 403) {
      return {
        error: "Sports API rejected the credentials",
        hint: "Check that SPORTS_API_KEY is a valid Highlightly key for the All Sports API plan.",
        code: "UPSTREAM_UNAUTHORIZED",
        upstreamStatus: result.status,
      };
    }
    if (result.status === 429) {
      return {
        error: "Sports API rate limit reached",
        hint: "The daily quota is exhausted. Wait for the reset or upgrade the plan.",
        code: "UPSTREAM_RATE_LIMITED",
        upstreamStatus: result.status,
      };
    }
    return {
      error: result.error || "Sports API request failed",
      hint: "The sports data provider returned an error. Try again shortly.",
      code: "UPSTREAM_ERROR",
      upstreamStatus: result.status,
    };
  }

  return {
    error: result.error || "Could not reach the sports API",
    hint: "The server running this app could not open an outbound HTTPS connection to sports.highlightly.net. Check firewall/egress rules, DNS, or proxy settings for the deployment environment.",
    code: "UPSTREAM_UNREACHABLE",
  };
}

/** Simple in-memory TTL cache shared by the data routes. */
export function createCache<T>(ttlMs: number) {
  const store = new Map<string, { data: T; timestamp: number }>();
  return {
    get(key: string): T | null {
      const hit = store.get(key);
      if (!hit) return null;
      if (Date.now() - hit.timestamp > ttlMs) {
        store.delete(key);
        return null;
      }
      return hit.data;
    },
    set(key: string, data: T): void {
      store.set(key, { data, timestamp: Date.now() });
      // Keep the map from growing without bound.
      if (store.size > 200) {
        const oldest = store.keys().next().value;
        if (oldest !== undefined) store.delete(oldest);
      }
    },
  };
}

/* ------------------------------------------------------------------ */
/* GitHub mirror (last-resort, works in firewalled environments)       */
/* ------------------------------------------------------------------ */
// Locked-down runners frequently allow only a short list of hosts (often
// GitHub + package registries). The relay publishes a snapshot of the live
// payload to a dedicated branch, so the dev server can still re-serve live
// events when both the direct call and the Supabase relay are blocked.
//
//   GITHUB_SNAPSHOT_RAW_BASE  override the raw base URL (default: this repo)
//   GITHUB_SNAPSHOT_BRANCH    branch holding snapshots (default: sports-snapshots)
//   GITHUB_TOKEN              enables publishing after a successful direct fetch

const GITHUB_REPO = process.env.GITHUB_SNAPSHOT_REPO || "steve7-7/sports-platforms-20";
const GITHUB_BRANCH = process.env.GITHUB_SNAPSHOT_BRANCH || "sports-snapshots";
const GITHUB_RAW_BASE = (
  process.env.GITHUB_SNAPSHOT_RAW_BASE || `https://raw.githubusercontent.com/${GITHUB_REPO}/${GITHUB_BRANCH}`
).replace(/\/+$/, "");
const SNAPSHOT_MAX_AGE_MS = 12 * 60 * 60 * 1000;

export interface SnapshotEnvelope<T> {
  updatedAt: string;
  via: string;
  payload: T;
}

/** Read the newest mirrored snapshot from GitHub (or any static host). */
export async function fetchFromGithubSnapshot<T>(name = "live-matches"): Promise<T | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10_000);
  try {
    // Raw hosts are blocked in some networks while api.github.com is allowed,
    // so try the Contents API first (base64, works with or without a token),
    // then fall back to a plain raw/static URL.
    let data: SnapshotEnvelope<T> | T | null = null;
    const apiRes = await fetch(
      `https://api.github.com/repos/${GITHUB_REPO}/contents/${name}.json?ref=${GITHUB_BRANCH}`,
      {
        headers: {
          accept: "application/vnd.github+json",
          "cache-control": "no-cache",
          ...(process.env.GITHUB_TOKEN ? { authorization: `Bearer ${process.env.GITHUB_TOKEN}` } : {}),
        },
        signal: controller.signal,
      },
    );
    if (apiRes.ok) {
      const meta = (await apiRes.json()) as { content?: string; encoding?: string };
      if (meta.content) {
        const text = Buffer.from(meta.content, (meta.encoding as BufferEncoding) || "base64").toString("utf8");
        data = JSON.parse(text) as SnapshotEnvelope<T> | T;
      }
    }

    if (!data) {
      const res = await fetch(`${GITHUB_RAW_BASE}/${name}.json`, {
        headers: { "cache-control": "no-cache", accept: "application/json" },
        signal: controller.signal,
      });
      if (!res.ok) return null;
      data = (await res.json()) as SnapshotEnvelope<T> | T;
    }
    if (data && typeof data === "object" && "payload" in (data as object)) {
      const envelope = data as SnapshotEnvelope<T>;
      const written = new Date(envelope.updatedAt).getTime();
      const age = Date.now() - written;
      // A clock-skewed writer can produce a negative age, which would otherwise
      // pass the staleness check forever. Treat unreadable or future timestamps
      // as unusable rather than trusting them.
      if (!Number.isFinite(written) || age < 0 || age > SNAPSHOT_MAX_AGE_MS) return null;
      return envelope.payload;
    }
    return data as T;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

const SUPABASE_SNAPSHOT_BASE = (
  process.env.SUPABASE_SNAPSHOT_URL ||
  (process.env.SUPABASE_RELAY_URL || process.env.VITE_SUPABASE_URL
    ? `${(process.env.SUPABASE_RELAY_URL || process.env.VITE_SUPABASE_URL || "").replace(/\/+$/, "")}/storage/v1/object/public/sports-snapshots`
    : "")
).replace(/\/+$/, "");

/**
 * Read the relay's public storage snapshot. Works through TLS-inspecting
 * proxies and needs no credentials, unlike the Edge Function endpoint.
 */
export async function fetchFromRelaySnapshot<T>(name = "live-matches"): Promise<T | null> {
  if (!SUPABASE_SNAPSHOT_BASE) return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12_000);
  try {
    const res = await fetch(`${SUPABASE_SNAPSHOT_BASE}/${name}.json`, {
      headers: { "cache-control": "no-cache", accept: "application/json" },
      signal: controller.signal,
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { payload?: T } | T;
    if (data && typeof data === "object" && "payload" in (data as object)) {
      return (data as { payload: T }).payload;
    }
    return data as T;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/** Publish a snapshot to GitHub so other environments can read it. Requires GITHUB_TOKEN. */
export async function publishToGithubSnapshot(name: string, payload: unknown): Promise<boolean> {
  const token = process.env.GITHUB_TOKEN;
  if (!token) return false;
  const api = `https://api.github.com/repos/${GITHUB_REPO}/contents`;
  const headers = {
    authorization: `Bearer ${token}`,
    accept: "application/vnd.github+json",
    "x-github-api-version": "2022-11-28",
    "content-type": "application/json",
  };
  try {
    const existing = await fetch(`${api}/${name}.json?ref=${GITHUB_BRANCH}`, { headers });
    let sha: string | undefined;
    if (existing.ok) {
      const meta = (await existing.json()) as { sha?: string };
      sha = meta.sha;
    }
    const content = Buffer.from(
      JSON.stringify({ updatedAt: new Date().toISOString(), via: "server", payload }, null, 0),
    ).toString("base64");
    const res = await fetch(`${api}/${name}.json`, {
      method: "PUT",
      headers,
      body: JSON.stringify({
        message: `snapshot: ${name} ${new Date().toISOString()}`,
        content,
        branch: GITHUB_BRANCH,
        ...(sha ? { sha } : {}),
      }),
    });
    if (!res.ok) console.warn(`[SNAPSHOT] publish ${name} failed: HTTP ${res.status}`);
    return res.ok;
  } catch (err) {
    console.warn(`[SNAPSHOT] publish ${name} error: ${(err as Error)?.message}`);
    return false;
  }
}
