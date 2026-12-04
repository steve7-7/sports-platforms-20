// Supabase Edge Function: recent form + head-to-head relay for momentum.
//
// Companion to `sports-relay`, `sports-match` and `sports-stats`. The momentum
// score itself is computed in the app (shared/sports-core.ts) — this function
// only forwards the two provider feeds that feed it, so the live-scores relay
// never has to be redeployed to ship a new derived calculation.
//
// Routes (all GET):
//   ?route=last-five-games&teamId=<id>              -> last 5 results for a team
//   ?route=head-2-head&teamIdOne=<id>&teamIdTwo=<id> -> last 10 meetings
//
// Returns the provider's raw `data` array so the app can parse it with the same
// code it uses for a direct call.
//
// Deploy: `supabase functions deploy sports-momentum --no-verify-jwt`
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
      // Form changes only when a team plays, but a finished match should show
      // up promptly; 5 minutes is a good balance against the daily quota.
      "cache-control": "public, max-age=300, s-maxage=300",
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
    return { ok: false, status: 0, error: `Relay could not reach the sports API (${(err as Error)?.name || "network error"})` };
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
    return { error, hint: "The relay could not reach sports.highlightly.net. Check the Supabase function logs.", code: "UPSTREAM_UNREACHABLE" };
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
    if (route === "last-five-games") {
      const teamId = numericId(url.searchParams.get("teamId"));
      if (!teamId) return json({ error: "A numeric teamId is required", code: "BAD_REQUEST" }, 400);

      const result = await callUpstream<{ data?: unknown[] }>(
        `/football/last-five-games?teamId=${encodeURIComponent(teamId)}`,
      );
      if (!result.ok) throw result;
      const rows = Array.isArray(result.data?.data) ? result.data!.data! : Array.isArray(result.data) ? result.data : [];
      return json(rows);
    }

    if (route === "head-2-head") {
      const one = numericId(url.searchParams.get("teamIdOne"));
      const two = numericId(url.searchParams.get("teamIdTwo"));
      if (!one || !two) return json({ error: "Numeric teamIdOne and teamIdTwo are required", code: "BAD_REQUEST" }, 400);

      const result = await callUpstream<{ data?: unknown[] }>(
        `/football/head-2-head?teamIdOne=${encodeURIComponent(one)}&teamIdTwo=${encodeURIComponent(two)}`,
      );
      if (!result.ok) throw result;
      const rows = Array.isArray(result.data?.data) ? result.data!.data! : Array.isArray(result.data) ? result.data : [];
      return json(rows);
    }

    return json(
      {
        error: `Unknown route "${route}"`,
        hint: "Supported: last-five-games (teamId), head-2-head (teamIdOne, teamIdTwo).",
        code: "NOT_FOUND",
      },
      404,
    );
  } catch (err) {
    const failure = err as { ok?: boolean; status?: number; error?: string };
    if (failure && failure.ok === false) {
      return json(failurePayload(failure.status ?? 0, failure.error || "Upstream failed"), failure.status === 429 ? 429 : 502);
    }
    console.error("momentum relay error", err);
    return json({ error: (err as Error)?.message || "Relay failed", code: "RELAY_ERROR" }, 500);
  }
}

Deno.serve(serve);
