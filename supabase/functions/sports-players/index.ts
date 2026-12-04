// Supabase Edge Function: player search, profile and statistics relay.
//
// Companion to `sports-relay`, `sports-match`, `sports-stats` and
// `sports-momentum`. Player data is its own feed family, so it gets its own
// function rather than redeploying the live-scores relay.
//
// Routes (all GET):
//   ?route=players&name=<name>&limit=<n>  -> provider player search
//   ?route=player&playerId=<id>           -> { summary, statistics } merged pair
//
// `player` returns both provider routes in one object so the app can build a
// single page payload without two round trips. Either half may be null when
// that upstream leg fails; the app renders what it gets.
//
// Deploy: `supabase functions deploy sports-players --no-verify-jwt`
// Secrets: HIGHLIGHTLY_API_KEY (or SPORTS_API_KEY).

const SPORTS_API_BASE_URL = "https://sports.highlightly.net";

const CORS_HEADERS: Record<string, string> = {
  "access-control-allow-origin": Deno.env.get("ALLOWED_ORIGIN") ?? "*",
  "access-control-allow-methods": "GET, OPTIONS",
  "access-control-allow-headers": "authorization, apikey, content-type, x-client-info",
  "access-control-max-age": "86400",
};

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...CORS_HEADERS,
      "content-type": "application/json; charset=utf-8",
      // Player detail refreshes once a day upstream; search every 15 minutes.
      "cache-control": "public, max-age=300, s-maxage=900",
    },
  });
}

async function callUpstream<T>(path: string): Promise<{ ok: boolean; status: number; data?: T; error?: string }> {
  const key = (Deno.env.get("HIGHLIGHTLY_API_KEY") ?? Deno.env.get("SPORTS_API_KEY") ?? "").trim();
  if (!key) return { ok: false, status: 0, error: "HIGHLIGHTLY_API_KEY is not configured on the relay" };

  const headers: Record<string, string> = { "x-rapidapi-key": key, accept: "application/json" };
  const host = Deno.env.get("SPORTS_API_HOST");
  if (host) headers["x-rapidapi-host"] = host;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12_000);
  try {
    const res = await fetch(`${SPORTS_API_BASE_URL}${path}`, { headers, signal: controller.signal });
    if (!res.ok) {
      const detail = (await res.text()).slice(0, 300);
      return { ok: false, status: res.status, error: `Sports API returned HTTP ${res.status}: ${detail}` };
    }
    return { ok: true, status: res.status, data: (await res.json()) as T };
  } catch (err) {
    return {
      ok: false,
      status: 0,
      error: `Relay could not reach the sports API (${(err as Error)?.name || "network error"})`,
    };
  } finally {
    clearTimeout(timer);
  }
}

function failurePayload(status: number, error: string) {
  if (status === 401 || status === 403) {
    return {
      error: "Sports API rejected the relay's credentials",
      hint: "Update the HIGHLIGHTLY_API_KEY secret on the Supabase relay.",
      code: "UPSTREAM_UNAUTHORIZED",
      upstreamStatus: status,
    };
  }
  if (status === 429) {
    return {
      error: "Sports API rate limit reached",
      hint: "Daily quota exhausted; wait for the reset or upgrade the plan.",
      code: "UPSTREAM_RATE_LIMITED",
      upstreamStatus: status,
    };
  }
  if (status === 0) {
    return {
      error,
      hint: "The relay could not reach sports.highlightly.net. Check the Supabase function logs.",
      code: "UPSTREAM_UNREACHABLE",
    };
  }
  return { error, hint: "The sports provider returned an error. Try again shortly.", code: "UPSTREAM_ERROR", upstreamStatus: status };
}

/** Provider ids are numeric; reject anything else before it reaches the upstream path. */
function numericId(value: string | null): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  return /^\d+$/.test(trimmed) ? trimmed : null;
}

async function serve(req: Request): Promise<Response> {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS_HEADERS });
  if (req.method !== "GET") return json({ error: "Method not allowed", code: "BAD_REQUEST" }, 405);

  const url = new URL(req.url);
  const route = (url.searchParams.get("route") ?? "").trim();

  try {
    if (route === "players") {
      const name = (url.searchParams.get("name") ?? "").trim().slice(0, 100);
      if (!name) return json({ error: "A name is required", code: "BAD_REQUEST" }, 400);
      const limit = Math.min(Math.max(Number.parseInt(url.searchParams.get("limit") ?? "25", 10) || 25, 1), 100);

      const result = await callUpstream<unknown>(
        `/football/players?name=${encodeURIComponent(name)}&limit=${limit}`,
      );
      if (!result.ok) throw result;
      return json(result.data);
    }

    if (route === "player") {
      const playerId = numericId(url.searchParams.get("playerId"));
      if (!playerId) return json({ error: "A numeric playerId is required", code: "BAD_REQUEST" }, 400);

      // Both legs are independent: return whichever halves succeeded so a
      // single failing endpoint still yields a usable profile.
      const [summary, statistics] = await Promise.all([
        callUpstream<unknown>(`/football/players/${playerId}`),
        callUpstream<unknown>(`/football/players/${playerId}/statistics`),
      ]);

      if (!summary.ok && !statistics.ok) {
        throw summary.status === 429 || statistics.status === 429 ? { ...summary, status: 429 } : summary;
      }

      return json({
        summary: summary.ok ? summary.data : null,
        statistics: statistics.ok ? statistics.data : null,
      });
    }

    return json(
      {
        error: `Unknown route "${route}"`,
        hint: "Supported: players (name), player (playerId).",
        code: "NOT_FOUND",
      },
      404,
    );
  } catch (err) {
    const failure = err as { ok?: boolean; status?: number; error?: string };
    if (failure && failure.ok === false) {
      return json(failurePayload(failure.status ?? 0, failure.error || "Upstream failed"), failure.status === 429 ? 429 : 502);
    }
    console.error("players relay error", err);
    return json({ error: (err as Error)?.message || "Relay failed", code: "RELAY_ERROR" }, 500);
  }
}

Deno.serve(serve);
