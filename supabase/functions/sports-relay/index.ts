// Supabase Edge Function: Highlightly sports relay.
//
// Purpose: some environments (locked-down sandboxes, corporate networks,
// certain CI runners) cannot reach sports.highlightly.net directly. This
// function runs on Supabase's network, holds the API key server-side, and
// serves the same normalised payloads the app's own API returns.
//
// Deploy: `supabase functions deploy sports-relay --no-verify-jwt`
// Secrets: HIGHLIGHTLY_API_KEY (or SPORTS_API_KEY), optional ALLOWED_ORIGIN.
//
// This file is intentionally self-contained: Supabase bundles from the
// functions folder, so it cannot import shared/ from the repo root.

const SPORTS_API_BASE_URL = "https://sports.highlightly.net";

const CORS_HEADERS: Record<string, string> = {
  "access-control-allow-origin": Deno.env.get("ALLOWED_ORIGIN") ?? "*",
  "access-control-allow-methods": "GET, OPTIONS",
  "access-control-allow-headers": "authorization, apikey, content-type, x-client-info",
  "access-control-max-age": "86400",
};

function json(body: unknown, status = 200, extra: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...CORS_HEADERS,
      "content-type": "application/json; charset=utf-8",
      "cache-control": "public, max-age=30, s-maxage=30",
      ...extra,
    },
  });
}

/* ----------------------------- mapping ----------------------------- */

interface RawMatch {
  id?: number | string;
  date?: string;
  country?: { code?: string; name?: string; logo?: string };
  homeTeam?: { name?: string; logo?: string };
  awayTeam?: { name?: string; logo?: string };
  league?: { id?: number; name?: string; logo?: string; season?: number };
  state?: { description?: string; clock?: number; score?: { current?: string } };
}

function parseScore(score?: string): [number, number] {
  if (!score) return [0, 0];
  const parts = String(score).match(/\d+/g);
  if (!parts || parts.length === 0) return [0, 0];
  const home = Number.parseInt(parts[0], 10);
  const away = parts.length > 1 ? Number.parseInt(parts[1], 10) : 0;
  return [Number.isFinite(home) ? home : 0, Number.isFinite(away) ? away : 0];
}

function mapStatus(description?: string): string {
  switch ((description || "").trim().toLowerCase()) {
    case "first half":
    case "second half":
    case "extra time":
    case "break time":
    case "penalties":
    case "in progress":
    case "suspended":
    case "interrupted":
      return "live";
    case "half time":
      return "halftime";
    case "finished":
    case "finished after penalties":
    case "finished after extra time":
    case "awarded":
      return "finished";
    case "not started":
    case "to be announced":
      return "upcoming";
    case "postponed":
      return "postponed";
    case "cancelled":
    case "abandoned":
      return "cancelled";
    default:
      return "unknown";
  }
}

function formatIn(date: Date, timezone: string, opts: Intl.DateTimeFormatOptions): string {
  try {
    return new Intl.DateTimeFormat("en-US", { timeZone: timezone, ...opts }).format(date);
  } catch {
    return "";
  }
}

function mapMatch(raw: RawMatch, timezone: string) {
  const state = raw.state?.description || "Unknown";
  const [homeScore, awayScore] = parseScore(raw.state?.score?.current);
  const kickoff = raw.date ? new Date(raw.date) : null;
  const valid = kickoff && !Number.isNaN(kickoff.getTime());
  return {
    id: raw.id != null ? String(raw.id) : `${raw.homeTeam?.name}-${raw.awayTeam?.name}-${raw.date}`,
    homeTeam: raw.homeTeam?.name || "Unknown",
    awayTeam: raw.awayTeam?.name || "Unknown",
    homeScore,
    awayScore,
    minute: typeof raw.state?.clock === "number" ? raw.state.clock : 0,
    status: mapStatus(state),
    state,
    league: raw.league?.name || "Football",
    leagueId: raw.league?.id != null ? String(raw.league.id) : undefined,
    season: raw.league?.season,
    kickoff: raw.date,
    date: valid ? formatIn(kickoff, timezone, { month: "short", day: "numeric" }) : undefined,
    time: valid ? formatIn(kickoff, timezone, { hour: "2-digit", minute: "2-digit", hour12: false }) : undefined,
    homeTeamLogo: raw.homeTeam?.logo,
    awayTeamLogo: raw.awayTeam?.logo,
    homeTeamFlag: raw.country?.logo,
    awayTeamFlag: raw.country?.logo,
  };
}

function todayInTimezone(timezone: string): string {
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: timezone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

function safeTimezone(tz: string | null): string {
  if (!tz) return "UTC";
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return tz;
  } catch {
    return "UTC";
  }
}

/* ----------------------------- handler ----------------------------- */

async function callUpstream<T>(path: string): Promise<{ ok: boolean; status: number; data?: T; error?: string; ms: number }> {
  const key = (Deno.env.get("HIGHLIGHTLY_API_KEY") ?? Deno.env.get("SPORTS_API_KEY") ?? "").trim();
  if (!key) {
    return { ok: false, status: 0, error: "HIGHLIGHTLY_API_KEY is not configured on the relay", ms: 0 };
  }
  const host = Deno.env.get("SPORTS_API_HOST");
  const headers: Record<string, string> = { "x-rapidapi-key": key, accept: "application/json" };
  if (host) headers["x-rapidapi-host"] = host;

  const started = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12_000);
  try {
    const res = await fetch(`${SPORTS_API_BASE_URL}${path}`, { headers, signal: controller.signal });
    const ms = Date.now() - started;
    if (!res.ok) {
      const detail = (await res.text()).slice(0, 300);
      return { ok: false, status: res.status, error: `Sports API returned HTTP ${res.status}: ${detail}`, ms };
    }
    return { ok: true, status: res.status, data: (await res.json()) as T, ms };
  } catch (err) {
    return {
      ok: false,
      status: 0,
      error: `Relay could not reach the sports API (${(err as Error)?.name || "network error"})`,
      ms: Date.now() - started,
    };
  } finally {
    clearTimeout(timer);
  }
}

function failurePayload(status: number, error: string) {
  if (status === 401 || status === 403) {
    return { error: "Sports API rejected the relay's credentials", hint: "Update the HIGHLIGHTLY_API_KEY secret on the Supabase relay.", code: "UPSTREAM_UNAUTHORIZED", upstreamStatus: status };
  }
  if (status === 429) {
    return { error: "Sports API rate limit reached", hint: "Daily quota exhausted; wait for the reset or upgrade the plan.", code: "UPSTREAM_RATE_LIMITED", upstreamStatus: status };
  }
  if (status === 0) {
    return { error, hint: "The relay could not reach sports.highlightly.net. Check the Supabase function logs and secrets.", code: "UPSTREAM_UNREACHABLE" };
  }
  return { error, hint: "The sports provider returned an error. Try again shortly.", code: "UPSTREAM_ERROR", upstreamStatus: status };
}

async function serveRelay(req: Request): Promise<Response> {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS_HEADERS });
  if (req.method !== "GET") return json({ error: "Method not allowed", code: "BAD_REQUEST" }, 405);

  const url = new URL(req.url);
  // Support both /sports-relay/<path> and ?path=<path>.
  const pathParam = url.searchParams.get("path");
  const route = (pathParam ?? url.pathname.replace(/^\/sports-relay\/?/, "")).replace(/\/+$/, "");
  const timezone = safeTimezone(url.searchParams.get("timezone"));
  const date = url.searchParams.get("date") || todayInTimezone(timezone);

  try {
    if (route === "" || route === "/" || route === "health") {
      const result = await callUpstream<{ data?: RawMatch[] }>(
        `/football/matches?date=${encodeURIComponent(date)}&timezone=${encodeURIComponent(timezone)}&limit=100`,
      );
      if (!result.ok) {
        return json({ ok: false, via: "relay", ...failurePayload(result.status, result.error || ""), checkedAt: new Date().toISOString(), date, responseMs: result.ms }, 200);
      }
      const raw = result.data?.data || [];
      const liveStates: Record<string, number> = {};
      for (const m of raw) {
        const key = m.state?.description || "Unknown";
        liveStates[key] = (liveStates[key] || 0) + 1;
      }
      const mapped = raw.map((m) => mapMatch(m, timezone));
      return json({
        ok: true,
        via: "relay",
        apiKeyConfigured: true,
        upstreamStatus: result.status,
        upstreamReachable: true,
        responseMs: result.ms,
        checkedAt: new Date().toISOString(),
        date,
        matchesToday: mapped.length,
        liveMatches: mapped.filter((m) => m.status === "live" || m.status === "halftime").length,
        liveStates,
      });
    }

    if (route === "live-matches" || route === "matches") {
      const limit = Math.min(Number.parseInt(url.searchParams.get("limit") || "100", 10) || 100, 100);
      const result = await callUpstream<{ data?: RawMatch[] }>(
        `/football/matches?date=${encodeURIComponent(date)}&timezone=${encodeURIComponent(timezone)}&limit=${limit}`,
      );
      if (!result.ok) return json(failurePayload(result.status, result.error || ""), result.status === 429 ? 429 : 502);
      const matches = (result.data?.data || []).map((m) => mapMatch(m, timezone));
      const order: Record<string, number> = { live: 0, halftime: 0, upcoming: 1, unknown: 2, postponed: 3, cancelled: 4, finished: 5 };
      matches.sort((a, b) => (order[a.status] ?? 9) - (order[b.status] ?? 9));
      return json({
        matches,
        count: matches.length,
        liveCount: matches.filter((m) => m.status === "live" || m.status === "halftime").length,
        date,
        timezone,
        updatedAt: new Date().toISOString(),
        source: "highlightly",
        cached: false,
        via: "relay",
      });
    }

    if (route === "leagues") {
      const limit = Math.min(Number.parseInt(url.searchParams.get("limit") || "100", 10) || 100, 100);
      const offset = Math.max(Number.parseInt(url.searchParams.get("offset") || "0", 10) || 0, 0);
      const query = new URLSearchParams({ limit: String(limit), offset: String(offset) });
      const countryCode = url.searchParams.get("country");
      if (countryCode) query.set("countryCode", countryCode);

      const result = await callUpstream<{
        data?: Array<{ id?: number; name?: string; logo?: string; country?: { code?: string; name?: string; logo?: string }; seasons?: Array<{ season?: number }> }>;
        pagination?: { totalCount?: number };
      }>(`/football/leagues?${query}`);
      if (!result.ok) return json(failurePayload(result.status, result.error || ""), result.status === 429 ? 429 : 502);

      const leagues = (result.data?.data || []).map((l) => {
        const seasons = (l.seasons || []).map((s) => s.season).filter((s): s is number => typeof s === "number").sort((a, b) => b - a);
        return {
          id: l.id != null ? String(l.id) : "",
          name: l.name || "Unknown league",
          country: l.country,
          countryCode: l.country?.code,
          logo: l.logo,
          season: seasons[0],
          seasons,
        };
      }).filter((l) => l.id);
      return json({ leagues, total: result.data?.pagination?.totalCount ?? leagues.length, count: leagues.length, limit, offset });
    }

    return json({ error: `Unknown relay route "${route}"`, code: "NOT_FOUND" }, 404);
  } catch (err) {
    console.error("relay error", err);
    return json({ error: (err as Error)?.message || "Relay failed", code: "RELAY_ERROR" }, 500);
  }
}

/* ------------------------------------------------------------------ */
/* Snapshot mirror                                                     */
/* ------------------------------------------------------------------ */
// The relay doubles as a tiny CDN for live data. After a successful upstream
// call it writes the normalised payload (and a timestamped .json file, which is
// what the GitHub mirror serves) to the public `sports-snapshots` bucket, so
// every other fallback layer — and other environments — can read live events
// without touching the sports provider at all.

const SNAPSHOT_BUCKET = "sports-snapshots";
const SNAPSHOT_MAX_AGE_MS = 6 * 60 * 60 * 1000; // never republish stale data

function supabaseAdmin() {
  const url = Deno.env.get("SUPABASE_URL") ?? "";
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  return { url, key, enabled: Boolean(url && key) };
}

/**
 * Publish the snapshot to the GitHub mirror branch as well, so networks that
 * can only reach GitHub still get fresh live events. Best effort: failures are
 * ignored (no GITHUB_MIRROR_TOKEN = skipped).
 */
async function mirrorToGithub(name: string, payload: unknown): Promise<void> {
  const token = Deno.env.get("GITHUB_MIRROR_TOKEN");
  const repo = Deno.env.get("GITHUB_MIRROR_REPO") ?? "steve7-7/sports-platforms-20";
  const branch = Deno.env.get("GITHUB_MIRROR_BRANCH") ?? "sports-snapshots";
  if (!token) return;
  const api = `https://api.github.com/repos/${repo}/contents/${name}.json`;
  const headers = {
    authorization: `Bearer ${token}`,
    accept: "application/vnd.github+json",
    "content-type": "application/json",
  };
  try {
    let sha: string | undefined;
    const existing = await fetch(`${api}?ref=${branch}`, { headers });
    if (existing.ok) {
      const meta = (await existing.json()) as { sha?: string };
      sha = meta.sha;
    }
    const envelope = { updatedAt: new Date().toISOString(), via: "relay", payload };
    const bytes = new TextEncoder().encode(JSON.stringify(envelope));
    let binary = "";
    for (const b of bytes) binary += String.fromCharCode(b);
    const content = btoa(binary);
    (await fetch(api, {
      method: "PUT",
      headers,
      body: JSON.stringify({
        message: `snapshot: ${name} ${new Date().toISOString()}`,
        content,
        branch,
        ...(sha ? { sha } : {}),
      }),
    })).ok;
  } catch (err) {
    console.warn("github mirror failed", (err as Error)?.message);
  }
}

async function mirrorSnapshot(name: string, payload: unknown, stamp?: string): Promise<void> {
  const { url, key, enabled } = supabaseAdmin();
  if (!enabled) return;
  try {
    const body = JSON.stringify(payload);
    const uploads: Array<Promise<unknown>> = [
      fetch(`${url}/storage/v1/object/${SNAPSHOT_BUCKET}/${name}.json`, {
        method: "POST",
        headers: { authorization: `Bearer ${key}`, "x-upsert": "true", "content-type": "application/json", "cache-control": "no-cache, max-age=0" },
        body,
      }),
    ];
    if (stamp) {
      uploads.push(
        fetch(`${url}/storage/v1/object/${SNAPSHOT_BUCKET}/${name}-${stamp}.json`, {
          method: "POST",
          headers: { authorization: `Bearer ${key}`, "x-upsert": "true", "content-type": "application/json", "cache-control": "public, max-age=31536000, immutable" },
          body,
        }),
      );
    }
    await Promise.allSettled(uploads);
  } catch (err) {
    console.warn("snapshot mirror failed", (err as Error)?.message);
  }
}

/** Re-serve the newest snapshot when the provider is unavailable or has no data yet. */
async function readSnapshot(name: string): Promise<unknown | null> {
  const { url } = supabaseAdmin();
  const publicUrl = Deno.env.get("SNAPSHOT_PUBLIC_URL") ?? (url ? `${url}/storage/v1/object/public/${SNAPSHOT_BUCKET}` : "");
  if (!publicUrl) return null;
  try {
    const res = await fetch(`${publicUrl.replace(/\/+$/, "")}/${name}.json`, { headers: { "cache-control": "no-cache" } });
    if (!res.ok) return null;
    const data = (await res.json()) as { updatedAt?: string; matches?: unknown[] };
    if (data?.updatedAt) {
      const age = Date.now() - new Date(data.updatedAt).getTime();
      if (Number.isFinite(age) && age > SNAPSHOT_MAX_AGE_MS) return null;
    }
    return data;
  } catch {
    return null;
  }
}

/* ------------------------------------------------------------------ */
/* Snapshot fallback + entrypoint                                      */
/* ------------------------------------------------------------------ */

Deno.serve(async (req: Request) => {
  const res = await serveRelay(req);

  // 1. Provider unavailable: re-serve the newest mirrored snapshot if fresh.
  if (req.method === "GET" && res.status >= 500) {
    try {
      const url = new URL(req.url);
      const route = (url.searchParams.get("path") ?? url.pathname.replace(/^\/sports-relay\/?/, "")).replace(/\/+$/, "");
      if (route === "live-matches" || route === "matches") {
        const snapshotData = await readSnapshot("live-matches");
        if (snapshotData) {
          return json({ ...(snapshotData as object), cached: true, via: "relay-snapshot" });
        }
      }
    } catch {
      /* fall through to the original error response */
    }
  }

  // 2. Mirror successful live payloads for the other fallback layers.
  if (req.method === "GET" && res.status === 200) {
    try {
      const url = new URL(req.url);
      const route = (url.searchParams.get("path") ?? url.pathname.replace(/^\/sports-relay\/?/, "")).replace(/\/+$/, "");
      const contentType = res.headers.get("content-type") ?? "";
      if ((route === "live-matches" || route === "matches") && contentType.includes("json")) {
        const body = await res.clone().json() as { matches?: unknown[] };
        if (Array.isArray(body?.matches) && body.matches.length > 0) {
          const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 16);
          await Promise.allSettled([
            mirrorSnapshot("live-matches", body, stamp),
            mirrorToGithub("live-matches", body),
          ]);
        }
      }
      if (route === "leagues" && contentType.includes("json")) {
        const body = await res.clone().json() as { leagues?: unknown[] };
        if (Array.isArray(body?.leagues) && body.leagues.length > 0) {
          await Promise.allSettled([
            mirrorSnapshot("leagues", body),
            mirrorToGithub("leagues", body),
          ]);
        }
      }
    } catch (err) {
      console.warn("mirror skipped", (err as Error)?.message);
    }
  }

  return res;
});
