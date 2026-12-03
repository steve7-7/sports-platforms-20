// Supabase Edge Function: match detail + live events relay.
//
// Companion to `sports-relay`. It exists separately so match timelines work in
// networks that cannot reach sports.highlightly.net, without redeploying the
// stable live-scores relay.
//
// Routes (all GET):
//   ?matchId=<id>            -> full detail payload { match, events, summary, ... }
//   ?matchId=<id>&route=events -> event feed only { matchId, events, summary, ... }
//
// Deploy: `supabase functions deploy sports-match --no-verify-jwt`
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
      "cache-control": "public, max-age=20, s-maxage=20",
    },
  });
}

/* ----------------------------- mapping ----------------------------- */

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

function safeTimezone(tz: string | null): string {
  if (!tz) return "UTC";
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return tz;
  } catch {
    return "UTC";
  }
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

function mapMatch(raw: RawMatch, timezone: string) {
  const state = raw.state?.description || "Unknown";
  const [homeScore, awayScore] = parseScore(raw.state?.score?.current);
  const kickoff = raw.date ? new Date(raw.date) : null;
  const valid = Boolean(kickoff && !Number.isNaN(kickoff.getTime()));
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
    date: valid && kickoff ? formatIn(kickoff, timezone, { month: "short", day: "numeric" }) : undefined,
    time: valid && kickoff ? formatIn(kickoff, timezone, { hour: "2-digit", minute: "2-digit", hour12: false }) : undefined,
    homeTeamLogo: raw.homeTeam?.logo,
    awayTeamLogo: raw.awayTeam?.logo,
    homeTeamFlag: raw.country?.logo,
    awayTeamFlag: raw.country?.logo,
  };
}

/* --------------------------- events --------------------------- */

function parseEventClock(time?: string | number | null) {
  if (time == null || time === "") return { minute: 0, addedTime: 0, clock: "", firstHalf: false };
  const match = String(time).match(/(\d+)(?:\s*\+\s*(\d+))?/);
  if (!match) return { minute: 0, addedTime: 0, clock: String(time), firstHalf: false };
  const minute = Number.parseInt(match[1], 10) || 0;
  const addedTime = match[2] ? Number.parseInt(match[2], 10) || 0 : 0;
  return { minute, addedTime, clock: addedTime ? `${minute}+${addedTime}` : String(minute), firstHalf: minute <= 45 };
}

function mapEventType(raw?: string | null): string {
  switch ((raw || "").trim().toLowerCase()) {
    case "goal": return "goal";
    case "own goal": return "ownGoal";
    case "penalty": return "penalty";
    case "missed penalty": return "missedPenalty";
    case "yellow card": return "yellowCard";
    case "red card": return "redCard";
    case "substitution": return "substitution";
    case "var goal confirmed": return "varGoalConfirmed";
    case "var goal cancelled": return "varGoalCancelled";
    case "var goal cancelled - offside":
    case "var goal cancelled – offside": return "varGoalCancelledOffside";
    case "var penalty": return "varPenalty";
    case "var penalty cancelled": return "varPenaltyCancelled";
    default: return "other";
  }
}

function describeEvent(event: Record<string, any>): string {
  const who = event.player ? ` — ${event.player}` : "";
  switch (event.type) {
    case "goal": return `Goal${who}${event.assist ? ` (assist: ${event.assist})` : ""}`;
    case "ownGoal": return `Own goal${who}`;
    case "penalty": return `Penalty scored${who}`;
    case "missedPenalty": return `Penalty missed${who}`;
    case "yellowCard": return `Yellow card${who}`;
    case "redCard": return `Red card${who}`;
    case "substitution":
      if (event.playerIn && event.playerOut) return `Substitution: ${event.playerIn} on, ${event.playerOut} off`;
      return `Substitution${who}`;
    case "varGoalConfirmed": return `VAR: goal confirmed${who}`;
    case "varGoalCancelled": return `VAR: goal cancelled${who}`;
    case "varGoalCancelledOffside": return `VAR: goal cancelled (offside)${who}`;
    case "varPenalty": return `VAR: penalty awarded${who}`;
    case "varPenaltyCancelled": return `VAR: penalty cancelled${who}`;
    default: return `${event.rawType || "Event"}${who}`;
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
        ...(type === "substitution" ? { playerIn: player, playerOut: substituted } : substituted ? { playerOut: substituted } : {}),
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
      case "ownGoal": goals += 1; break;
      case "penalty": penalties += 1; goals += 1; break;
      case "missedPenalty": penalties += 1; break;
      case "yellowCard": yellowCards += 1; break;
      case "redCard": redCards += 1; break;
      case "substitution": substitutions += 1; break;
      case "varGoalConfirmed":
      case "varGoalCancelled":
      case "varGoalCancelledOffside":
      case "varPenalty":
      case "varPenaltyCancelled": varDecisions += 1; break;
      default: break;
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

function extractMatchRecord(payload: unknown): RawMatch | null {
  if (!payload) return null;
  if (Array.isArray(payload)) {
    const first = payload[0] as any;
    if (!first) return null;
    const candidate = (first.match ?? first) as RawMatch;
    if (!candidate.homeTeam && !candidate.awayTeam && !candidate.state) return null;
    return candidate;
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

const POSITIONS = ["Goalkeeper", "Defender", "Midfielder", "Forward"];

function normalisePosition(raw?: string | null): string {
  const value = (raw || "").trim().toLowerCase();
  return POSITIONS.find((p) => p.toLowerCase() === value) || "Unknown";
}

function parseFormation(formation?: string, rows = 0): number[] {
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
    position: normalisePosition(raw.position),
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
    shape: parseFormation(raw.formation, grid.length),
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

/* ----------------------------- upstream ----------------------------- */

async function callUpstream<T>(path: string): Promise<{ ok: boolean; status: number; data?: T; error?: string; ms: number }> {
  const key = (Deno.env.get("HIGHLIGHTLY_API_KEY") ?? Deno.env.get("SPORTS_API_KEY") ?? "").trim();
  if (!key) return { ok: false, status: 0, error: "HIGHLIGHTLY_API_KEY is not configured on the relay", ms: 0 };

  const headers: Record<string, string> = { "x-rapidapi-key": key, accept: "application/json" };
  const host = Deno.env.get("SPORTS_API_HOST");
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
    return { ok: false, status: 0, error: `Relay could not reach the sports API (${(err as Error)?.name || "network error"})`, ms: Date.now() - started };
  } finally {
    clearTimeout(timer);
  }
}

function failure(status: number, error: string) {
  if (status === 401 || status === 403) return { error: "Sports API rejected the relay's credentials", code: "UPSTREAM_UNAUTHORIZED", upstreamStatus: status };
  if (status === 429) return { error: "Sports API rate limit reached", code: "UPSTREAM_RATE_LIMITED", upstreamStatus: status };
  if (status === 0) return { error, code: "UPSTREAM_UNREACHABLE" };
  return { error, code: "UPSTREAM_ERROR", upstreamStatus: status };
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS_HEADERS });
  if (req.method !== "GET") return json({ error: "Method not allowed", code: "BAD_REQUEST" }, 405);

  const url = new URL(req.url);
  const route = (url.searchParams.get("route") ?? url.pathname.replace(/^\/sports-match\/?/, "")).replace(/\/+$/, "");
  const matchId = (url.searchParams.get("matchId") || url.searchParams.get("id") || "").trim();
  const wantsEvents = route === "events";
  const wantsLineups = route === "lineups";
  if (!/^\d+$/.test(matchId)) return json({ error: "matchId must be numeric", code: "BAD_REQUEST" }, 400);

  const timezone = safeTimezone(url.searchParams.get("timezone"));
  const date = url.searchParams.get("date") || todayInTimezone(timezone);

  try {
    if (wantsLineups) {
      const lineupsRes = await callUpstream<unknown>(`/football/lineups/${matchId}`);
      if (lineupsRes.ok && lineupsRes.data) {
        const payload = extractLineupsPayload(lineupsRes.data);
        if (payload) return json(buildLineupsResponse(matchId, payload, "relay"));
      }
      return json({
        error: `Lineups for match ${matchId} are not published yet`,
        code: "LINEUPS_UNAVAILABLE",
      }, 502);
    }

    let feedEvents: RawEvent[] = [];
    if (wantsEvents) {
      const eventsRes = await callUpstream<unknown>(`/football/events/${matchId}`);
      if (eventsRes.ok && eventsRes.data) feedEvents = extractEvents(eventsRes.data);
      // Do not return yet: the match record is needed to decide home vs away
      // for every event, because the events payload carries no teams.
    }

    let record: RawMatch | null = null;
    let failureInfo: { error: string } | null = null;
    const detailRes = await callUpstream<unknown>(`/football/matches/${matchId}`);
    if (detailRes.ok && detailRes.data) record = extractMatchRecord(detailRes.data);
    else failureInfo = failure(detailRes.status, detailRes.error || "");

    if (!record) {
      const listed = await callUpstream<{ data?: RawMatch[] }>(
        `/football/matches?date=${encodeURIComponent(date)}&timezone=${encodeURIComponent(timezone)}&limit=100`,
      );
      record = (listed.data?.data || []).find((m) => String(m.id) === matchId) || null;
      if (!record && listed.error) failureInfo = failure(listed.status, listed.error);
    }

    if (!record) {
      if (wantsEvents && feedEvents.length) {
        const orphan = buildDetail({ id: matchId, state: { description: "In progress" }, events: feedEvents }, timezone, "relay-events");
        return json({ matchId, events: orphan.events, summary: orphan.summary, updatedAt: orphan.updatedAt, via: orphan.via });
      }
      return json(failureInfo || { error: `Match ${matchId} not found`, code: "NOT_FOUND" }, 502);
    }

    if (wantsEvents && feedEvents.length && !(record.events && record.events.length)) {
      record = { ...record, events: feedEvents };
    }

    const detail = buildDetail(record, timezone, "relay");
    if (wantsEvents) {
      return json({ matchId, events: detail.events, summary: detail.summary, updatedAt: detail.updatedAt, via: detail.via });
    }
    return json(detail);
  } catch (err) {
    console.error("sports-match error", err);
    return json({ error: (err as Error)?.message || "Relay failed", code: "RELAY_ERROR" }, 500);
  }
});
