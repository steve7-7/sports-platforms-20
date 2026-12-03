import { SPORTS_API_BASE_URL } from "./highlightly";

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
