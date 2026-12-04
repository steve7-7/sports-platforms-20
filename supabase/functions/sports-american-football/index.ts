// Supabase Edge Function: American football (NFL / NCAA FBS) relay.
//
// American football is a third provider namespace (/american-football/*) with
// its own shapes — four quarters plus up to two overtime periods, legal ties,
// a clock that counts down — so it gets its own function rather than growing
// the football or basketball relays.
//
// Routes (all GET):
//   ?route=af-matches   &date=&leagueType=&season=&timezone=&limit=
//   ?route=af-standings &leagueType=&season=&limit=
//
// Each returns the raw provider payload; the app normalises from there, which
// keeps the shared builders as the single source of truth for shapes.
//
// Deploy: `supabase functions deploy sports-american-football --no-verify-jwt`
// Secrets: HIGHLIGHTLY_API_KEY (or SPORTS_API_KEY).

const SPORTS_API_BASE_URL = "https://sports.highlightly.net/american-football";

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
      // Scores move once a minute; a short cache keeps the scoreboard fresh
      // without burning the daily quota.
      "cache-control": "public, max-age=30, s-maxage=45",
    },
  });
}

async function callUpstream<T>(
  path: string,
): Promise<{ ok: boolean; status: number; data?: T; error?: string }> {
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
  return {
    error,
    hint: "The sports provider returned an error. Try again shortly.",
    code: "UPSTREAM_ERROR",
    upstreamStatus: status,
  };
}

function numericId(value: string | null): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  return /^\d+$/.test(trimmed) ? trimmed : null;
}

function isoDate(value: string | null): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  return /^\d{4}-\d{2}-\d{2}$/.test(trimmed) ? trimmed : null;
}

function todayUtc(): string {
  return new Date().toISOString().slice(0, 10);
}

async function serve(req: Request): Promise<Response> {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS_HEADERS });
  if (req.method !== "GET") return json({ error: "Method not allowed", code: "BAD_REQUEST" }, 405);

  const url = new URL(req.url);
  const route = (url.searchParams.get("route") ?? "").trim();

  try {
    if (route === "af-matches") {
      const query = new URLSearchParams();
      // The provider needs at least one primary filter; a date always works.
      query.set("date", isoDate(url.searchParams.get("date")) ?? todayUtc());
      const timezone = (url.searchParams.get("timezone") ?? "").trim();
      if (timezone) query.set("timezone", timezone);
      const limit = Math.min(
        Math.max(Number.parseInt(url.searchParams.get("limit") ?? "100", 10) || 100, 1),
        100,
      );
      query.set("limit", String(limit));

      // `league` is the upstream parameter that separates NFL from college.
      const leagueType = (url.searchParams.get("leagueType") ?? "").trim();
      if (leagueType) query.set("league", leagueType);
      const season = numericId(url.searchParams.get("season"));
      if (season) query.set("season", season);

      const result = await callUpstream<unknown>(`/matches?${query}`);
      if (!result.ok) throw result;
      return json(result.data);
    }

    if (route === "af-standings") {
      const query = new URLSearchParams();
      const leagueType = (url.searchParams.get("leagueType") ?? "NFL").trim() || "NFL";
      query.set("leagueType", leagueType);
      const limit = Math.min(
        Math.max(Number.parseInt(url.searchParams.get("limit") ?? "100", 10) || 100, 1),
        100,
      );
      query.set("limit", String(limit));
      const season = numericId(url.searchParams.get("season"));
      if (season) query.set("year", season);

      const result = await callUpstream<unknown>(`/standings?${query}`);
      if (!result.ok) throw result;
      return json(result.data);
    }

    return json(
      {
        error: `Unknown route "${route}"`,
        hint: "Supported: af-matches, af-standings.",
        code: "NOT_FOUND",
      },
      404,
    );
  } catch (err) {
    const failure = err as { ok?: boolean; status?: number; error?: string };
    if (failure && failure.ok === false) {
      return json(
        failurePayload(failure.status ?? 0, failure.error || "Upstream failed"),
        failure.status === 429 ? 429 : 502,
      );
    }
    console.error("american football relay error", err);
    return json({ error: (err as Error)?.message || "Relay failed", code: "RELAY_ERROR" }, 500);
  }
}

Deno.serve(serve);
