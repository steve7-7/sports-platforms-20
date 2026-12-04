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
  events?: RawEvent[];
}

interface RawEvent {
  team?: { id?: number; name?: string; logo?: string };
  time?: string;
  type?: string;
  playerId?: number | null;
  player?: string | null;
  assistingPlayerId?: number | null;
  assist?: string | null;
  substituted?: string | null;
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

/* --------------------------- events --------------------------- */

function parseEventClock(time?: string | number | null) {
  if (time == null || time === "") return { minute: 0, addedTime: 0, clock: "", firstHalf: false };
  const match = String(time).match(/(\d+)(?:\s*\+\s*(\d+))?/);
  if (!match) return { minute: 0, addedTime: 0, clock: String(time), firstHalf: false };
  const minute = Number.parseInt(match[1], 10) || 0;
  const addedTime = match[2] ? Number.parseInt(match[2], 10) || 0 : 0;
  return {
    minute,
    addedTime,
    clock: addedTime ? `${minute}+${addedTime}` : String(minute),
    firstHalf: minute <= 45,
  };
}

function mapEventType(raw?: string | null): string {
  switch ((raw || "").trim().toLowerCase()) {
    case "goal":
      return "goal";
    case "own goal":
      return "ownGoal";
    case "penalty":
      return "penalty";
    case "missed penalty":
      return "missedPenalty";
    case "yellow card":
      return "yellowCard";
    case "red card":
      return "redCard";
    case "substitution":
      return "substitution";
    case "var goal confirmed":
      return "varGoalConfirmed";
    case "var goal cancelled":
      return "varGoalCancelled";
    case "var goal cancelled - offside":
    case "var goal cancelled – offside":
      return "varGoalCancelledOffside";
    case "var penalty":
      return "varPenalty";
    case "var penalty cancelled":
      return "varPenaltyCancelled";
    default:
      return "other";
  }
}

function describeEvent(event: Record<string, any>): string {
  const who = event.player ? ` — ${event.player}` : "";
  switch (event.type) {
    case "goal":
      return `Goal${who}${event.assist ? ` (assist: ${event.assist})` : ""}`;
    case "ownGoal":
      return `Own goal${who}`;
    case "penalty":
      return `Penalty scored${who}`;
    case "missedPenalty":
      return `Penalty missed${who}`;
    case "yellowCard":
      return `Yellow card${who}`;
    case "redCard":
      return `Red card${who}`;
    case "substitution":
      if (event.playerIn && event.playerOut) return `Substitution: ${event.playerIn} on, ${event.playerOut} off`;
      return `Substitution${who}`;
    case "varGoalConfirmed":
      return `VAR: goal confirmed${who}`;
    case "varGoalCancelled":
      return `VAR: goal cancelled${who}`;
    case "varGoalCancelledOffside":
      return `VAR: goal cancelled (offside)${who}`;
    case "varPenalty":
      return `VAR: penalty awarded${who}`;
    case "varPenaltyCancelled":
      return `VAR: penalty cancelled${who}`;
    default:
      return `${event.rawType || "Event"}${who}`;
  }
}

function mapEvents(rawEvents: RawEvent[] | undefined, match: Record<string, any>) {
  return (rawEvents || [])
    .filter((e) => e && (e.type || e.player))
    .map((e, index) => {
      const clock = parseEventClock(e.time);
      const teamName = e.team?.name || "";
      const side = teamName && teamName === match.awayTeam ? "away" : "home";
      const type = mapEventType(e.type);
      const player = e.player || undefined;
      const substituted = e.substituted || undefined;
      const event: Record<string, any> = {
        id: `${index}-${clock.clock}-${type}-${player || teamName}`,
        rawType: e.type || "Event",
        type,
        side,
        teamName: teamName || (side === "home" ? match.homeTeam : match.awayTeam),
        teamLogo: e.team?.logo || (side === "home" ? match.homeTeamLogo : match.awayTeamLogo),
        minute: clock.minute,
        addedTime: clock.addedTime,
        clock: clock.clock,
        firstHalf: clock.firstHalf,
        player,
        playerId: e.playerId ?? undefined,
        assist: e.assist || undefined,
        assistId: e.assistingPlayerId ?? undefined,
        ...(type === "substitution"
          ? { playerIn: player, playerOut: substituted }
          : substituted
            ? { playerOut: substituted }
            : {}),
      };
      event.description = describeEvent(event);
      return event;
    });
}

function summariseEvents(events: Record<string, any>[]) {
  let goals = 0, yellowCards = 0, redCards = 0, substitutions = 0, varDecisions = 0, penalties = 0, injuryTimeEvents = 0;
  for (const e of events) {
    switch (e.type) {
      case "goal":
      case "ownGoal":
        goals += 1;
        break;
      case "penalty":
        penalties += 1;
        goals += 1;
        break;
      case "missedPenalty":
        penalties += 1;
        break;
      case "yellowCard":
        yellowCards += 1;
        break;
      case "redCard":
        redCards += 1;
        break;
      case "substitution":
        substitutions += 1;
        break;
      case "varGoalConfirmed":
      case "varGoalCancelled":
      case "varGoalCancelledOffside":
      case "varPenalty":
      case "varPenaltyCancelled":
        varDecisions += 1;
        break;
      default:
        break;
    }
    if (e.addedTime > 0) injuryTimeEvents += 1;
  }
  return { total: events.length, goals, yellowCards, redCards, substitutions, varDecisions, penalties, injuryTimeEvents };
}

function scoreFromEvents(events: Record<string, any>[]) {
  let home = 0, away = 0;
  for (const e of events) {
    if (e.type === "goal" || e.type === "penalty") e.side === "home" ? home++ : away++;
    else if (e.type === "ownGoal") e.side === "home" ? away++ : home++;
  }
  return { home, away };
}

function buildDetail(raw: RawMatch, timezone: string, via: string) {
  const match = mapMatch(raw, timezone);
  const events = mapEvents(raw.events, match);
  return {
    match,
    events,
    summary: summariseEvents(events),
    scoreFromEvents: scoreFromEvents(events),
    updatedAt: new Date().toISOString(),
    via,
    live: match.status === "live" || match.status === "halftime",
  };
}

function extractMatchRecord(payload: unknown): RawMatch | null {
  if (!payload) return null;
  if (Array.isArray(payload)) {
    const first = payload[0] as any;
    if (!first) return null;
    if (first.match) return first.match as RawMatch;
    return first as RawMatch;
  }
  const obj = payload as any;
  if (obj.match && typeof obj.match === "object") return obj.match as RawMatch;
  if (obj.data) return extractMatchRecord(obj.data);
  return null;
}

function extractEvents(payload: unknown): RawEvent[] {
  if (!payload) return [];
  if (Array.isArray(payload)) {
    const first = payload[0] as any;
    if (first && Array.isArray(first.events)) return first.events as RawEvent[];
    if (first && first.type) return payload as RawEvent[];
    return [];
  }
  const obj = payload as any;
  if (Array.isArray(obj.events)) return obj.events as RawEvent[];
  if (obj.data) return extractEvents(obj.data);
  return [];
}

/* ----------------------------- lineups ----------------------------- */

interface RawLineupPlayer {
  id?: number | null;
  name?: string;
  number?: number | null;
  position?: string;
}

interface RawLineupTeam {
  id?: number;
  name?: string;
  logo?: string;
  formation?: string;
  initialLineup?: RawLineupPlayer[][];
  substitutes?: RawLineupPlayer[];
}

const LINEUP_POSITIONS = ["Goalkeeper", "Defender", "Midfielder", "Forward"];

function normaliseLineupPosition(raw?: string | null): string {
  const value = (raw || "").trim().toLowerCase();
  return LINEUP_POSITIONS.find((p) => p.toLowerCase() === value) || "Unknown";
}

function parseLineupFormation(formation?: string, rows = 0): number[] {
  const parts = (formation || "")
    .split(/[^\d]+/)
    .map((p) => Number.parseInt(p, 10))
    .filter((n) => Number.isFinite(n) && n > 0);
  if (!parts.length) return [];
  const outfield = parts.reduce((a, b) => a + b, 0);
  if (outfield !== 10) return rows ? parts : [];
  return [1, ...parts];
}

function mapLineupPlayer(raw: RawLineupPlayer, starter: boolean, line?: number, slot?: number) {
  return {
    id: raw.id ?? undefined,
    name: raw.name || "Unknown player",
    number: typeof raw.number === "number" ? raw.number : undefined,
    position: normaliseLineupPosition(raw.position),
    starter,
    ...(line != null ? { line } : {}),
    ...(slot != null ? { slot } : {}),
  };
}

function mapTeamLineup(raw?: RawLineupTeam | null) {
  if (!raw || (!raw.name && !raw.formation && !raw.initialLineup?.length && !raw.substitutes?.length)) return null;
  const grid = Array.isArray(raw.initialLineup) ? raw.initialLineup : [];
  const starters: ReturnType<typeof mapLineupPlayer>[] = [];
  grid.forEach((row, lineIndex) => {
    (row || []).forEach((player, slot) => {
      if (player && (player.name || player.id != null)) starters.push(mapLineupPlayer(player, true, lineIndex, slot));
    });
  });
  const bench = (raw.substitutes || [])
    .filter((player) => player && (player.name || player.id != null))
    .map((player) => mapLineupPlayer(player, false));
  return {
    teamId: raw.id != null ? String(raw.id) : undefined,
    name: raw.name || "Unknown",
    logo: raw.logo,
    formation: raw.formation || "",
    starters,
    bench,
    shape: parseLineupFormation(raw.formation, grid.length),
  };
}

function extractLineupsPayload(payload: unknown): { homeTeam?: RawLineupTeam; awayTeam?: RawLineupTeam } | null {
  if (!payload) return null;
  if (Array.isArray(payload)) return extractLineupsPayload(payload[0]);
  const obj = payload as { homeTeam?: RawLineupTeam; awayTeam?: RawLineupTeam; data?: unknown };
  if (obj.homeTeam || obj.awayTeam) return obj;
  if (obj.data) return extractLineupsPayload(obj.data);
  return null;
}

function buildLineupsResponse(matchId: string, payload: unknown, via: string) {
  const body = extractLineupsPayload(payload) || {};
  const home = mapTeamLineup(body.homeTeam);
  const away = mapTeamLineup(body.awayTeam);
  return {
    matchId,
    home,
    away,
    confirmed: Boolean(home?.starters.length && away?.starters.length),
    updatedAt: new Date().toISOString(),
    via,
  };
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

/**
 * Qualification zones for domestic leagues only. The provider does not label
 * these, so they are inferred — and withheld for cups and continental tables,
 * where "relegation" has no meaning.
 */
const CUP_NAME_PATTERN =
  /champions league|europa league|conference league|libertadores|sudamericana|copa|cup|coupe|pokal|trophy|super ?cup|supercopa|shield|world cup|euro(?:pean)? championship|copa america|afcon|gold cup|nations league|qualif/i;

function zoneForRank(rank: number, totalRows: number, leagueName?: string): string | null {
  if (leagueName && CUP_NAME_PATTERN.test(leagueName)) return null;
  // Above ~24 rows this is a continental league or group phase, not a division.
  if (totalRows > 24) return null;
  if (totalRows < 4) return null;
  const fromBottom = totalRows - rank + 1;
  if (totalRows <= 6) {
    if (rank === 1) return "champions";
    if (rank >= totalRows) return "relegation";
    return null;
  }
  if (rank <= 4) return "champions";
  if (rank === 5) return "europa";
  if (rank === 6) return "conference";
  if (fromBottom <= 3) return "relegation";
  return null;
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

    if (route === "match" || route === "match-detail") {
      const matchId = url.searchParams.get("matchId") || url.searchParams.get("id") || "";
      if (!/^\d+$/.test(matchId)) return json({ error: "matchId must be numeric", code: "BAD_REQUEST" }, 400);

      let record: RawMatch | null = null;
      const detail = await callUpstream<unknown>(`/football/matches/${matchId}`);
      if (detail.ok && detail.data) record = extractMatchRecord(detail.data);

      if (!record) {
        const listed = await callUpstream<{ data?: RawMatch[] }>(
          `/football/matches?date=${encodeURIComponent(date)}&timezone=${encodeURIComponent(timezone)}&limit=100`,
        );
        record = (listed.data?.data || []).find((m) => String(m.id) === matchId) || null;
      }
      if (!record) return json({ error: `Match ${matchId} not found`, code: "NOT_FOUND" }, 404);
      return json(buildDetail(record, timezone, "relay"));
    }

    if (route === "events") {
      const matchId = url.searchParams.get("matchId") || url.searchParams.get("id") || "";
      if (!/^\d+$/.test(matchId)) return json({ error: "matchId must be numeric", code: "BAD_REQUEST" }, 400);

      const eventsRes = await callUpstream<unknown>(`/football/events/${matchId}`);
      const feedEvents = eventsRes.ok && eventsRes.data ? extractEvents(eventsRes.data) : [];

      // Resolve the match record too: it is what makes each event's home/away
      // side unambiguous.
      const detailRes = await callUpstream<unknown>(`/football/matches/${matchId}`);
      let record = detailRes.ok ? extractMatchRecord(detailRes.data) : null;
      if (record && feedEvents.length && !(record.events && record.events.length)) {
        record = { ...record, events: feedEvents };
      }
      if (record) {
        const detail = buildDetail(record, timezone, "relay");
        return json({ matchId, events: detail.events, summary: detail.summary, updatedAt: detail.updatedAt, via: detail.via });
      }
      if (feedEvents.length) {
        const orphan = buildDetail({ id: matchId, state: { description: "In progress" }, events: feedEvents } as RawMatch, timezone, "relay-events");
        return json({ matchId, events: orphan.events, summary: orphan.summary, updatedAt: orphan.updatedAt, via: orphan.via });
      }
      return json({ error: `Event feed for match ${matchId} unavailable`, code: "EVENTS_UNAVAILABLE" }, 502);
    }

    if (route === "standings") {
      const leagueId = url.searchParams.get("leagueId") || url.searchParams.get("id") || "";
      const season = url.searchParams.get("season") || "";
      if (!/^\d+$/.test(leagueId)) return json({ error: "leagueId must be numeric", code: "BAD_REQUEST" }, 400);
      if (!/^\d{4}$/.test(season)) return json({ error: "season is required (e.g. 2026)", code: "BAD_REQUEST" }, 400);

      const result = await callUpstream<{
        groups?: Array<{
          name?: string;
          standings?: Array<{
            position?: number;
            points?: number;
            form?: string;
            team?: { id?: number | string; name?: string; logo?: string };
            total?: { games?: number; wins?: number; draws?: number; loses?: number; scoredGoals?: number; receivedGoals?: number };
            home?: { games?: number; wins?: number; draws?: number; loses?: number; scoredGoals?: number; receivedGoals?: number };
            away?: { games?: number; wins?: number; draws?: number; loses?: number; scoredGoals?: number; receivedGoals?: number };
          }>;
        }>;
        league?: { id?: number; name?: string; logo?: string; season?: number };
      }>(`/football/standings?leagueId=${encodeURIComponent(leagueId)}&season=${encodeURIComponent(season)}`);
      if (!result.ok) return json(failurePayload(result.status, result.error || ""), result.status === 429 ? 429 : 502);

      const split = (stats?: { games?: number; wins?: number; draws?: number; loses?: number; scoredGoals?: number; receivedGoals?: number }) => {
        if (!stats) return undefined;
        const goalsFor = stats.scoredGoals ?? 0;
        const goalsAgainst = stats.receivedGoals ?? 0;
        const wins = stats.wins ?? 0;
        const draws = stats.draws ?? 0;
        return {
          played: stats.games ?? 0,
          wins,
          draws,
          losses: stats.loses ?? 0,
          goalsFor,
          goalsAgainst,
          goalDifference: goalsFor - goalsAgainst,
          points: wins * 3 + draws,
        };
      };

      const groups = (result.data?.groups || []).map((group) => {
        const rows = (group.standings || []).map((row) => {
          const total = row.total || {};
          const goalsFor = total.scoredGoals ?? 0;
          const goalsAgainst = total.receivedGoals ?? 0;
          const played = total.games ?? 0;
          const points = row.points ?? 0;
          const providerForm = (row.form || "")
            .toUpperCase()
            .split("")
            .filter((c) => c === "W" || c === "D" || c === "L")
            .slice(-5);
          const home = split(row.home);
          const away = split(row.away);
          return {
            rank: row.position ?? 0,
            team: {
              id: row.team?.id != null ? String(row.team.id) : "",
              name: row.team?.name || "Unknown",
              logo: row.team?.logo,
            },
            played,
            wins: total.wins ?? 0,
            draws: total.draws ?? 0,
            losses: total.loses ?? 0,
            goalsFor,
            goalsAgainst,
            goalDifference: goalsFor - goalsAgainst,
            points,
            pointsPerGame: played > 0 ? Math.round((points / played) * 100) / 100 : 0,
            ...(providerForm.length ? { form: providerForm, formString: providerForm.join("") } : {}),
            ...(home ? { home } : {}),
            ...(away ? { away } : {}),
          };
        });
        // Zones are inferred from rank, and only for domestic divisions.
        const leagueName = result.data?.league?.name;
        const zoned = rows.map((row) => ({ ...row, zone: zoneForRank(row.rank, rows.length, leagueName) }));
        return { name: group.name || "Table", rows: zoned };
      });

      return json({
        league: {
          id: leagueId,
          name: result.data?.league?.name || "League",
          logo: result.data?.league?.logo,
          season: result.data?.league?.season ?? Number(season),
        },
        groups,
        updatedAt: new Date().toISOString(),
        formLength: 5,
        via: "relay",
      });
    }

    if (route === "lineups") {
      const matchId = url.searchParams.get("matchId") || url.searchParams.get("id") || "";
      if (!/^\d+$/.test(matchId)) return json({ error: "matchId must be numeric", code: "BAD_REQUEST" }, 400);
      const res = await callUpstream<unknown>(`/football/lineups/${matchId}`);
      if (!res.ok || !res.data) {
        return json({
          error: `Lineups for match ${matchId} are not published yet`,
          code: "LINEUPS_UNAVAILABLE",
        }, 502);
      }
      return json(buildLineupsResponse(matchId, res.data, "relay"));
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
      if (route === "match" || route === "match-detail" || route === "events") {
        const id = (url.searchParams.get("matchId") || url.searchParams.get("id") || "").replace(/[^0-9]/g, "");
        if (id) {
          const name = route === "events" ? `events-${id}` : `match-${id}`;
          const snapshotData = await readSnapshot(name);
          if (snapshotData) {
            return json({ ...(snapshotData as object), cached: true, via: "relay-snapshot" });
          }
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
      if ((route === "match" || route === "match-detail") && contentType.includes("json")) {
        const body = await res.clone().json() as { match?: { id?: unknown }; events?: unknown[] };
        const id = body?.match?.id != null ? String(body.match.id) : (url.searchParams.get("matchId") || url.searchParams.get("id") || "");
        if (id) await Promise.allSettled([mirrorSnapshot(`match-${id}`, body), mirrorToGithub(`match-${id}`, body)]);
      }
      if (route === "events" && contentType.includes("json")) {
        const id = url.searchParams.get("matchId") || url.searchParams.get("id") || "";
        const body = await res.clone().json() as { events?: unknown[] };
        if (id && Array.isArray(body?.events)) {
          await Promise.allSettled([mirrorSnapshot(`events-${id}`, body), mirrorToGithub(`events-${id}`, body)]);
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
