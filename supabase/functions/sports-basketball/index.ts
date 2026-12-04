// Supabase Edge Function: basketball relay.
//
// Basketball is a separate provider namespace (/basketball/*) with its own
// shapes, so it gets its own function rather than growing the football relay.
//
// Routes (all GET):
//   ?route=basketball-countries
//   ?route=basketball-leagues   &country=&season=&search=&limit=&offset=
//   ?route=basketball-matches   &date=&timezone=&leagueId=&leagueName=&season=&country=&limit=
//   ?route=basketball-standings &leagueId=&season=
//   ?route=basketball-match      &matchId=
//   ?route=basketball-statistics &matchId=
//   ?route=basketball-last-five  &teamId=
//   ?route=basketball-head-to-head &teamOne=&teamTwo=
//   ?route=basketball-team-stats &teamId=&fromDate=&timezone=
//
// Each returns the provider payload (or the normalised table for standings),
// and the app normalises from there.
//
// Deploy: `supabase functions deploy sports-basketball --no-verify-jwt`
// Secrets: HIGHLIGHTLY_API_KEY (or SPORTS_API_KEY).

const SPORTS_API_BASE_URL = "https://sports.highlightly.net/basketball";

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
    return {
      error,
      hint: "The relay could not reach sports.highlightly.net. Check the Supabase function logs.",
      code: "UPSTREAM_UNREACHABLE",
    };
  }
  return { error, hint: "The sports provider returned an error. Try again shortly.", code: "UPSTREAM_ERROR", upstreamStatus: status };
}

function numericId(value: string | null): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  return /^\d+$/.test(trimmed) ? trimmed : null;
}

function isoDate(value: string | null): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return null;
  return trimmed;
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
    if (route === "basketball-countries") {
      const result = await callUpstream<unknown>("/countries");
      if (!result.ok) throw result;
      return json(result.data);
    }

    if (route === "basketball-leagues") {
      const query = new URLSearchParams();
      const limit = Math.min(Math.max(Number.parseInt(url.searchParams.get("limit") ?? "100", 10) || 100, 1), 100);
      const offset = Math.max(Number.parseInt(url.searchParams.get("offset") ?? "0", 10) || 0, 0);
      query.set("limit", String(limit));
      query.set("offset", String(offset));
      const country = (url.searchParams.get("country") ?? "").trim();
      if (country) query.set("countryCode", country);
      const season = numericId(url.searchParams.get("season"));
      if (season) query.set("season", season);
      const search = (url.searchParams.get("search") ?? "").trim();
      if (search) query.set("leagueName", search);

      const result = await callUpstream<unknown>(`/leagues?${query}`);
      if (!result.ok) throw result;
      return json(result.data);
    }

    if (route === "basketball-matches") {
      const query = new URLSearchParams();
      // The provider needs at least one primary filter; a date always works.
      query.set("date", isoDate(url.searchParams.get("date")) ?? todayUtc());
      const timezone = (url.searchParams.get("timezone") ?? "").trim();
      if (timezone) query.set("timezone", timezone);
      const limit = Math.min(Math.max(Number.parseInt(url.searchParams.get("limit") ?? "100", 10) || 100, 1), 100);
      query.set("limit", String(limit));

      const leagueId = numericId(url.searchParams.get("leagueId"));
      if (leagueId) query.set("leagueId", leagueId);
      const leagueName = (url.searchParams.get("leagueName") ?? "").trim();
      if (leagueName) query.set("leagueName", leagueName);
      const season = numericId(url.searchParams.get("season"));
      if (season) query.set("season", season);
      const country = (url.searchParams.get("country") ?? "").trim();
      if (country) query.set("countryCode", country);

      const result = await callUpstream<unknown>(`/matches?${query}`);
      if (!result.ok) throw result;
      return json(result.data);
    }

    if (route === "basketball-standings") {
      const leagueId = numericId(url.searchParams.get("leagueId"));
      const season = numericId(url.searchParams.get("season"));
      if (!leagueId || !season) {
        return json({ error: "Numeric leagueId and season are required", code: "BAD_REQUEST" }, 400);
      }
      const result = await callUpstream<unknown>(
        `/standings?leagueId=${encodeURIComponent(leagueId)}&season=${encodeURIComponent(season)}`,
      );
      if (!result.ok) throw result;
      return json(result.data);
    }

    if (route === "basketball-match") {
      const matchId = numericId(url.searchParams.get("matchId"));
      if (!matchId) return json({ error: "Numeric matchId is required", code: "BAD_REQUEST" }, 400);
      const result = await callUpstream<unknown>(`/matches/${encodeURIComponent(matchId)}`);
      if (!result.ok) throw result;
      return json(result.data);
    }

    if (route === "basketball-statistics") {
      const matchId = numericId(url.searchParams.get("matchId"));
      if (!matchId) return json({ error: "Numeric matchId is required", code: "BAD_REQUEST" }, 400);
      const result = await callUpstream<unknown>(`/statistics/${encodeURIComponent(matchId)}`);
      if (!result.ok) throw result;
      return json(result.data);
    }

    if (route === "basketball-last-five") {
      const teamId = numericId(url.searchParams.get("teamId"));
      if (!teamId) return json({ error: "Numeric teamId is required", code: "BAD_REQUEST" }, 400);
      const result = await callUpstream<unknown>(`/last-five-games?teamId=${encodeURIComponent(teamId)}`);
      if (!result.ok) throw result;
      return json(result.data);
    }

    if (route === "basketball-head-to-head") {
      const teamOne = numericId(url.searchParams.get("teamOne"));
      const teamTwo = numericId(url.searchParams.get("teamTwo"));
      if (!teamOne || !teamTwo) {
        return json({ error: "Numeric teamOne and teamTwo are required", code: "BAD_REQUEST" }, 400);
      }
      const result = await callUpstream<unknown>(
        `/head-2-head?teamIdOne=${encodeURIComponent(teamOne)}&teamIdTwo=${encodeURIComponent(teamTwo)}`,
      );
      if (!result.ok) throw result;
      return json(result.data);
    }

    if (route === "basketball-team-stats") {
      const teamId = numericId(url.searchParams.get("teamId"));
      if (!teamId) return json({ error: "Numeric teamId is required", code: "BAD_REQUEST" }, 400);
      // fromDate is mandatory upstream; default to a year back rather than 400.
      const fromDate = isoDate(url.searchParams.get("fromDate")) ?? `${new Date().getUTCFullYear() - 1}-07-01`;
      const query = new URLSearchParams({ fromDate });
      const timezone = (url.searchParams.get("timezone") ?? "").trim();
      if (timezone) query.set("timezone", timezone);
      const result = await callUpstream<unknown>(`/teams/statistics/${encodeURIComponent(teamId)}?${query}`);
      if (!result.ok) throw result;
      return json(result.data);
    }

    return json(
      {
        error: `Unknown route "${route}"`,
        hint:
          "Supported: basketball-countries, basketball-leagues, basketball-matches, basketball-standings, " +
          "basketball-match, basketball-statistics, basketball-last-five, basketball-head-to-head, basketball-team-stats.",
        code: "NOT_FOUND",
      },
      404,
    );
  } catch (err) {
    const failure = err as { ok?: boolean; status?: number; error?: string };
    if (failure && failure.ok === false) {
      return json(failurePayload(failure.status ?? 0, failure.error || "Upstream failed"), failure.status === 429 ? 429 : 502);
    }
    console.error("basketball relay error", err);
    return json({ error: (err as Error)?.message || "Relay failed", code: "RELAY_ERROR" }, 500);
  }
}

Deno.serve(serve);
