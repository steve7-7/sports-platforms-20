/**
 * Provider-agnostic sports data core, shared by every compute environment:
 * the Vite/Express dev server (Node), Vercel/Netlify functions, and the
 * Supabase Edge Function relay (Deno). Keep this file dependency-free and
 * limited to standard JS + fetch so it runs unchanged everywhere.
 */

/** Base URL for the Highlightly All Sports API (football lives under /football). */
export const SPORTS_API_BASE_URL = "https://sports.highlightly.net";

/** Normalised match status used by the UI. */
export type MatchStatus =
  | "live"
  | "halftime"
  | "finished"
  | "upcoming"
  | "postponed"
  | "cancelled"
  | "unknown";

/** A match shaped for the ScoreHub UI (independent of the upstream provider). */
export interface LiveMatch {
  id: string;
  homeTeam: string;
  awayTeam: string;
  homeScore: number;
  awayScore: number;
  /** Minute of play when the provider reports a clock, otherwise 0. */
  minute: number;
  status: MatchStatus;
  /** Raw provider state, e.g. "Second half", "Half time", "Not started". */
  state: string;
  league?: string;
  leagueId?: string;
  season?: number;
  /** ISO kick-off timestamp. */
  kickoff?: string;
  /** Short localised date, e.g. "Dec 3". */
  date?: string;
  /** Localised kick-off time, e.g. "19:30". */
  time?: string;
  homeTeamLogo?: string;
  awayTeamLogo?: string;
  homeTeamFlag?: string;
  awayTeamFlag?: string;
}

export interface LiveMatchesResponse {
  matches: LiveMatch[];
  count: number;
  liveCount: number;
  date: string;
  timezone: string;
  updatedAt: string;
  source: "highlightly";
  /** True when the payload was served from the server-side cache. */
  cached: boolean;
}

export interface SportsApiError {
  error: string;
  /** Human readable next step, safe to show in the UI. */
  hint?: string;
  code?: string;
  upstreamStatus?: number;
}

export interface LeagueSummary {
  id: string;
  name: string;
  country?: { code?: string; name?: string; logo?: string };
  countryCode?: string;
  logo?: string;
  season?: number;
  seasons?: number[];
}

export interface LeaguesResponse {
  leagues: LeagueSummary[];
  total: number;
  count: number;
  limit: number;
  offset: number;
}

export interface StandingsSplit {
  played: number;
  wins: number;
  draws: number;
  losses: number;
  goalsFor: number;
  goalsAgainst: number;
  goalDifference: number;
  points: number;
}

export interface StandingsRow {
  rank: number;
  team: { id: string; name: string; logo?: string };
  played: number;
  wins: number;
  draws: number;
  losses: number;
  goalsFor: number;
  goalsAgainst: number;
  goalDifference: number;
  points: number;
  /** Points per game, for a quick strength read. */
  pointsPerGame?: number;
  /** Recent results, oldest first, e.g. ["W","W","D","L","W"]. */
  form?: FormResult[];
  /** Compact badge form, e.g. "WWDLL". */
  formString?: string;
  /** Qualification / relegation band inferred from the rank. */
  zone?: "champions" | "europa" | "conference" | "relegation" | null;
  /** Home-only record, when the provider publishes it. */
  home?: StandingsSplit;
  /** Away-only record, when the provider publishes it. */
  away?: StandingsSplit;
  /** True when form came from live results rather than a provider field. */
  formDerived?: boolean;
}

export interface StandingsGroup {
  name: string;
  rows: StandingsRow[];
}

export interface StandingsResponse {
  league: { id: string; name: string; logo?: string; season?: number };
  groups: StandingsGroup[];
  updatedAt: string;
  /** How many recent matches each row's form covers. */
  formLength?: number;
  /** Which leg supplied the table: server | relay | snapshot. */
  via?: string;
}

export interface SportsApiHealth {
  ok: boolean;
  apiKeyConfigured: boolean;
  upstreamStatus: number | null;
  upstreamReachable: boolean;
  responseMs: number | null;
  checkedAt: string;
  date: string;
  /** Which code path produced the data: "server" or "relay". */
  via?: string;
  matchesToday: number | null;
  liveMatches: number | null;
  liveStates: Record<string, number>;
  error?: string;
  hint?: string;
}

/* ------------------------------------------------------------------ */
/* Highlightly payload shapes + mapping                                */
/* ------------------------------------------------------------------ */

/** Minimal shape of a Highlightly match as documented at highlightly.net. */
export interface HighlightlyMatch {
  id?: number | string;
  round?: string;
  /** ISO kick-off timestamp. */
  date?: string;
  country?: { code?: string; name?: string; logo?: string };
  homeTeam?: { id?: number; name?: string; logo?: string; type?: string };
  awayTeam?: { id?: number; name?: string; logo?: string; type?: string };
  league?: { id?: number; name?: string; logo?: string; season?: number };
  state?: {
    description?: string;
    /** Current minute of the match. */
    clock?: number;
    /** "Home - Away" scores, e.g. "3 - 1". */
    score?: { current?: string; penalties?: string };
  };
}

export interface HighlightlyMatchesPayload {
  data?: HighlightlyMatch[];
  pagination?: { totalCount?: number; offset?: number; limit?: number };
  plan?: { tier?: string; message?: string };
}

/** Parse Highlightly's "3 - 1" score string into numbers. */
export function parseScore(score?: string): [number, number] {
  if (!score) return [0, 0];
  const parts = String(score).match(/\d+/g);
  if (!parts || parts.length === 0) return [0, 0];
  const home = Number.parseInt(parts[0], 10);
  const away = parts.length > 1 ? Number.parseInt(parts[1], 10) : 0;
  return [Number.isFinite(home) ? home : 0, Number.isFinite(away) ? away : 0];
}

/**
 * Map a Highlightly `state.description` to a normalised status.
 * Full list of states: highlightly.net/football-api/documentation/matches/
 */
export function mapStatus(description?: string): MatchStatus {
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

/** Statuses considered "in play" for the live ticker. */
export const LIVE_STATUSES: MatchStatus[] = ["live", "halftime"];

/** Normalise one Highlightly match into the shape the UI consumes. */
export function mapMatch(raw: HighlightlyMatch, timezone = "UTC"): LiveMatch {
  const state = raw.state?.description || "Unknown";
  const status = mapStatus(state);
  const [homeScore, awayScore] = parseScore(raw.state?.score?.current);

  let date: string | undefined;
  let time: string | undefined;
  if (raw.date) {
    const kickoff = new Date(raw.date);
    if (!Number.isNaN(kickoff.getTime())) {
      date = formatDate(kickoff, timezone);
      time = formatTime(kickoff, timezone);
    }
  }

  return {
    id: raw.id != null ? String(raw.id) : `${raw.homeTeam?.name}-${raw.awayTeam?.name}-${raw.date}`,
    homeTeam: raw.homeTeam?.name || "Unknown",
    awayTeam: raw.awayTeam?.name || "Unknown",
    homeScore,
    awayScore,
    minute: typeof raw.state?.clock === "number" ? raw.state.clock : 0,
    status,
    state,
    league: raw.league?.name || "Football",
    leagueId: raw.league?.id != null ? String(raw.league.id) : undefined,
    season: raw.league?.season,
    kickoff: raw.date,
    date,
    time,
    homeTeamLogo: raw.homeTeam?.logo,
    awayTeamLogo: raw.awayTeam?.logo,
    homeTeamFlag: raw.country?.logo,
    awayTeamFlag: raw.country?.logo,
  };
}

/** YYYY-MM-DD for "today" in the given timezone. */
export function todayInTimezone(timezone = "UTC", now: Date = new Date()): string {
  try {
    // en-CA formats as YYYY-MM-DD.
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: timezone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(now);
  } catch {
    return now.toISOString().slice(0, 10);
  }
}

export function formatDate(d: Date, timezone = "UTC"): string {
  try {
    return new Intl.DateTimeFormat("en-US", {
      timeZone: timezone,
      month: "short",
      day: "numeric",
    }).format(d);
  } catch {
    return d.toISOString().slice(5, 10);
  }
}

export function formatTime(d: Date, timezone = "UTC"): string {
  try {
    return new Intl.DateTimeFormat("en-GB", {
      timeZone: timezone,
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).format(d);
  } catch {
    return d.toISOString().slice(11, 16);
  }
}

/** Validate an IANA timezone, falling back to UTC. */
export function safeTimezone(tz?: string | null): string {
  if (!tz) return "UTC";
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return tz;
  } catch {
    return "UTC";
  }
}

/** Build the /api/live-matches payload from raw provider matches. */
export function buildLiveMatchesResponse(
  rawMatches: HighlightlyMatch[],
  { date, timezone, cached }: { date: string; timezone: string; cached: boolean },
): LiveMatchesResponse {
  const matches = rawMatches.map((m) => mapMatch(m, timezone));
  const order: Record<string, number> = {
    live: 0,
    halftime: 0,
    upcoming: 1,
    unknown: 2,
    postponed: 3,
    cancelled: 4,
    finished: 5,
  };
  matches.sort((a, b) => (order[a.status] ?? 9) - (order[b.status] ?? 9));
  return {
    matches,
    count: matches.length,
    liveCount: matches.filter((m) => m.status === "live" || m.status === "halftime").length,
    date,
    timezone,
    updatedAt: new Date().toISOString(),
    source: "highlightly",
    cached,
  };
}

/* ------------------------------------------------------------------ */
/* Match events (goals, assists, cards, subs, VAR, penalties)          */
/* ------------------------------------------------------------------ */

/** Normalised event type used by the timeline UI. */
export type MatchEventType =
  | "goal"
  | "ownGoal"
  | "penalty"
  | "missedPenalty"
  | "yellowCard"
  | "redCard"
  | "substitution"
  | "varGoalConfirmed"
  | "varGoalCancelled"
  | "varGoalCancelledOffside"
  | "varPenalty"
  | "varPenaltyCancelled"
  | "other";

export type MatchEventSide = "home" | "away";

export interface MatchEvent {
  /** Stable id for React keys. */
  id: string;
  /** Raw provider label, e.g. "Goal", "VAR Goal Cancelled - Offside". */
  rawType: string;
  type: MatchEventType;
  side: MatchEventSide;
  teamName: string;
  teamLogo?: string;
  /** Base minute, e.g. 45 for "45+1". */
  minute: number;
  /** Added/injury time, e.g. 1 for "45+1" (0 when not present). */
  addedTime: number;
  /** Display minute, e.g. "45+1" or "90". */
  clock: string;
  /** True when the event happened in first-half stoppage time. */
  firstHalf: boolean;
  player?: string;
  playerId?: number;
  assist?: string;
  assistId?: number;
  /** Player taken off (substitutions only). */
  playerOut?: string;
  /** Player coming on (substitutions only). */
  playerIn?: string;
  /** Short human readable summary for compact feeds. */
  description: string;
}

/** Raw event as returned by Highlightly `/football/events/{id}`. */
export interface HighlightlyEvent {
  team?: { id?: number; name?: string; logo?: string };
  /** "45+1", "90+3", "17" … */
  time?: string;
  /** Goal | Own Goal | Penalty | Missed Penalty | Yellow Card | Red Card |
   *  Substitution | VAR Goal Confirmed | VAR Goal Cancelled | VAR Penalty |
   *  VAR Penalty Cancelled | VAR Goal Cancelled - Offside */
  type?: string;
  playerId?: number | null;
  player?: string | null;
  assistingPlayerId?: number | null;
  assist?: string | null;
  substituted?: string | null;
}

/** Parse "45+1" / "90+3" / "17" into base minute + added time. */
export function parseEventClock(time?: string | number | null): {
  minute: number;
  addedTime: number;
  clock: string;
  firstHalf: boolean;
} {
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

/** Map the provider's type label to our normalised event type. */
export function mapEventType(raw?: string | null): MatchEventType {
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

/** Human readable summary, e.g. "Goal — M. Mamdouh (assist J. Johanson)". */
export function describeEvent(event: MatchEvent): string {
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
      if (event.playerIn) return `Substitution: ${event.playerIn} on`;
      if (event.playerOut) return `Substitution: ${event.playerOut} off`;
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

/**
 * Normalise provider events against the match's home/away teams.
 *
 * Substitutions are normalised so `playerIn` is always the player coming on and
 * `playerOut` the one going off: the provider puts the substitute coming on in
 * `player` and the player leaving in `substituted`.
 */
export function mapEvents(
  rawEvents: HighlightlyEvent[] | undefined,
  match: { homeTeam: string; awayTeam: string; homeTeamLogo?: string; awayTeamLogo?: string },
): MatchEvent[] {
  return (rawEvents || [])
    .filter((e) => e && (e.type || e.player))
    .map((e, index) => {
      const clock = parseEventClock(e.time);
      const teamName = e.team?.name || "";
      const side: MatchEventSide = teamName && teamName === match.awayTeam ? "away" : "home";
      const type = mapEventType(e.type);

      const player = e.player || undefined;
      const substituted = e.substituted || undefined;
      const base = {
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
      };
      const event: MatchEvent = {
        ...base,
        description: "",
        ...(type === "substitution"
          ? { playerIn: player, playerOut: substituted }
          : substituted
            ? { playerOut: substituted }
            : {}),
      };
      event.description = describeEvent(event);
      return event;
    })
    .sort((a, b) => a.minute - b.minute || a.addedTime - b.addedTime);
}

/** Count goals per side from a normalised event list (own goals count for the opposition). */
export function goalsFromEvents(events: MatchEvent[]): { home: number; away: number } {
  let home = 0;
  let away = 0;
  for (const e of events) {
    if (e.type === "goal" || e.type === "penalty") {
      if (e.side === "home") home += 1;
      else away += 1;
    } else if (e.type === "ownGoal") {
      if (e.side === "home") away += 1;
      else home += 1;
    }
  }
  return { home, away };
}

/** Aggregate timeline metadata used by the UI badges. */
export function summariseEvents(events: MatchEvent[]): {
  total: number;
  goals: number;
  yellowCards: number;
  redCards: number;
  substitutions: number;
  varDecisions: number;
  penalties: number;
  injuryTimeEvents: number;
  latest?: MatchEvent;
} {
  let goals = 0, yellowCards = 0, redCards = 0, substitutions = 0, varDecisions = 0, penalties = 0, injuryTimeEvents = 0;
  for (const e of events) {
    switch (e.type) {
      case "goal":
      case "ownGoal":
        goals += 1;
        break;
      case "penalty":
      case "missedPenalty":
        penalties += 1;
        if (e.type === "penalty") goals += 1;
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
  return {
    total: events.length,
    goals,
    yellowCards,
    redCards,
    substitutions,
    varDecisions,
    penalties,
    injuryTimeEvents,
    latest: events.length ? events[events.length - 1] : undefined,
  };
}

/* ------------------------------------------------------------------ */
/* Match detail + events payload                                       */
/* ------------------------------------------------------------------ */

export interface MatchDetailResponse {
  match: LiveMatch;
  /** All events, oldest first. */
  events: MatchEvent[];
  summary: {
    total: number;
    goals: number;
    yellowCards: number;
    redCards: number;
    substitutions: number;
    varDecisions: number;
    penalties: number;
    injuryTimeEvents: number;
  };
  /** Score derived from the event feed (useful when state.score lags). */
  scoreFromEvents: { home: number; away: number };
  updatedAt: string;
  /** Where the payload came from: direct provider, relay, or a snapshot. */
  via: string;
  live: boolean;
}

/** Provider match detail: `/football/matches/{id}` returns an array of one. */
export interface HighlightlyMatchDetail extends HighlightlyMatch {
  events?: HighlightlyEvent[];
}

/** Assemble the normalised detail payload from a provider match record. */
export function buildMatchDetail(
  raw: HighlightlyMatchDetail,
  { timezone = "UTC", via = "server" }: { timezone?: string; via?: string } = {},
): MatchDetailResponse {
  const match = mapMatch(raw, timezone);
  const events = mapEvents(raw.events, {
    homeTeam: match.homeTeam,
    awayTeam: match.awayTeam,
    homeTeamLogo: match.homeTeamLogo,
    awayTeamLogo: match.awayTeamLogo,
  });
  const { total, goals, yellowCards, redCards, substitutions, varDecisions, penalties, injuryTimeEvents } =
    summariseEvents(events);
  return {
    match,
    events,
    summary: { total, goals, yellowCards, redCards, substitutions, varDecisions, penalties, injuryTimeEvents },
    scoreFromEvents: goalsFromEvents(events),
    updatedAt: new Date().toISOString(),
    via,
    live: match.status === "live" || match.status === "halftime",
  };
}

/**
 * Accept an already-normalised LiveMatch (e.g. from a snapshot mirror) and
 * convert it back to the provider shape so the same mapper handles both.
 */
export function recordFromLiveMatch(match: LiveMatch): HighlightlyMatchDetail {
  return {
    id: Number.parseInt(match.id, 10) || match.id,
    date: match.kickoff,
    homeTeam: { name: match.homeTeam, logo: match.homeTeamLogo },
    awayTeam: { name: match.awayTeam, logo: match.awayTeamLogo },
    league: match.league
      ? { id: Number.parseInt(match.leagueId || "", 10) || undefined, name: match.league }
      : undefined,
    state: {
      description: match.state,
      clock: match.minute,
      score: { current: `${match.homeScore} - ${match.awayScore}` },
    },
  } as HighlightlyMatchDetail;
}

/**
 * Build a detail payload from any match-shaped record: a raw provider match, a
 * normalised LiveMatch from a snapshot, or a provider list entry.
 */
export function buildDetailFromRecord(
  record: unknown,
  { timezone = "UTC", via = "server" }: { timezone?: string; via?: string } = {},
): MatchDetailResponse | null {
  if (!record || typeof record !== "object") return null;
  const candidate = record as HighlightlyMatchDetail & Partial<LiveMatch>;
  // A normalised LiveMatch carries flat homeTeam/awayTeam strings.
  if (typeof candidate.homeTeam === "string" && typeof candidate.awayTeam === "string") {
    return buildMatchDetail(recordFromLiveMatch(candidate as LiveMatch), { timezone, via });
  }
  return buildMatchDetail(candidate, { timezone, via });
}

/** Pull the provider match record out of either `/matches/{id}` or `/events/{id}` shapes. */
export function extractMatchRecord(payload: unknown): HighlightlyMatchDetail | null {
  if (!payload) return null;
  if (Array.isArray(payload)) {
    const first = payload[0] as HighlightlyMatchDetail | { match?: HighlightlyMatchDetail } | undefined;
    if (!first) return null;
    if ((first as { match?: HighlightlyMatchDetail }).match) return (first as { match: HighlightlyMatchDetail }).match;
    // A bare event list must not be mistaken for a match record.
    const candidate = first as HighlightlyMatchDetail;
    if (!candidate.homeTeam && !candidate.awayTeam && !candidate.state) return null;
    return candidate;
  }
  const obj = payload as { data?: unknown; match?: HighlightlyMatchDetail; events?: unknown };
  if (obj.match && typeof obj.match === "object") return obj.match;
  if (Array.isArray(obj.data)) return extractMatchRecord(obj.data);
  if (obj.data && typeof obj.data === "object") return extractMatchRecord(obj.data);
  return null;
}

/** Pull the raw event list out of `/events/{id}` or a match record. */
export function extractEvents(payload: unknown): HighlightlyEvent[] {
  if (!payload) return [];
  if (Array.isArray(payload)) {
    const first = payload[0];
    if (first && typeof first === "object" && Array.isArray((first as { events?: unknown }).events)) {
      return (first as { events: HighlightlyEvent[] }).events;
    }
    if (first && typeof first === "object" && (first as HighlightlyEvent).type) {
      return payload as HighlightlyEvent[];
    }
    return [];
  }
  const obj = payload as { data?: unknown; events?: unknown };
  if (Array.isArray(obj.events)) return obj.events as HighlightlyEvent[];
  if (obj.data) return extractEvents(obj.data);
  return [];
}

/* ------------------------------------------------------------------ */
/* Lineups                                                             */
/* ------------------------------------------------------------------ */

export type PlayerPosition = "Goalkeeper" | "Defender" | "Midfielder" | "Forward" | "Unknown";

export interface LineupPlayer {
  id?: number;
  name: string;
  /** Shirt number, when the provider supplies one. */
  number?: number;
  position: PlayerPosition;
  /** True for the starting XI, false for the bench. */
  starter: boolean;
  /** Row index within the formation grid (0 = goalkeeper). */
  line?: number;
  /** Column index within that row, used to lay players out on a pitch. */
  slot?: number;
}

export interface TeamLineup {
  teamId?: string;
  name: string;
  logo?: string;
  /** e.g. "4-2-3-1"; empty when the provider has not published one yet. */
  formation: string;
  starters: LineupPlayer[];
  bench: LineupPlayer[];
  /** Formation rows as counts, e.g. [1, 4, 2, 3, 1]; empty when unknown. */
  shape: number[];
}

export interface LineupsResponse {
  matchId: string;
  home: TeamLineup | null;
  away: TeamLineup | null;
  /** True when both sides have a confirmed XI. */
  confirmed: boolean;
  updatedAt: string;
  /** Which leg supplied the data: server | relay | snapshot. */
  via: string;
}

/** Provider shape: `/football/lineups/{matchId}`. */
export interface HighlightlyLineupPlayer {
  id?: number | null;
  name?: string;
  number?: number | null;
  position?: string;
}

export interface HighlightlyLineupTeam {
  id?: number;
  name?: string;
  logo?: string;
  formation?: string;
  initialLineup?: HighlightlyLineupPlayer[][];
  substitutes?: HighlightlyLineupPlayer[];
}

export interface HighlightlyLineupsPayload {
  homeTeam?: HighlightlyLineupTeam;
  awayTeam?: HighlightlyLineupTeam;
}

const POSITIONS: PlayerPosition[] = ["Goalkeeper", "Defender", "Midfielder", "Forward"];

export function normalisePosition(raw?: string | null): PlayerPosition {
  const value = (raw || "").trim().toLowerCase();
  const match = POSITIONS.find((p) => p.toLowerCase() === value);
  return match || "Unknown";
}

/** Parse "4-2-3-1" into row counts, validating against the player grid. */
export function parseFormation(formation?: string, rows = 0): number[] {
  const parts = (formation || "")
    .split(/[^\d]+/)
    .map((p) => Number.parseInt(p, 10))
    .filter((n) => Number.isFinite(n) && n > 0);
  if (!parts.length) return [];
  const outfield = parts.reduce((a, b) => a + b, 0);
  // 10 outfield players plus the keeper is a full XI.
  if (outfield !== 10) return rows ? parts : [];
  return [1, ...parts];
}

function mapLineupPlayer(
  raw: HighlightlyLineupPlayer,
  starter: boolean,
  line?: number,
  slot?: number,
): LineupPlayer {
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

export function mapTeamLineup(raw?: HighlightlyLineupTeam | null): TeamLineup | null {
  if (!raw || (!raw.name && !raw.formation && !raw.initialLineup?.length && !raw.substitutes?.length)) {
    return null;
  }

  const grid = Array.isArray(raw.initialLineup) ? raw.initialLineup : [];
  const starters: LineupPlayer[] = [];
  grid.forEach((row, lineIndex) => {
    (row || []).forEach((player, slot) => {
      if (player && (player.name || player.id != null)) {
        starters.push(mapLineupPlayer(player, true, lineIndex, slot));
      }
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

/** Group a team's starters into formation rows for a pitch layout. */
export function lineupRows(lineup: TeamLineup | null): LineupPlayer[][] {
  if (!lineup || !lineup.starters.length) return [];
  const rows: LineupPlayer[][] = [];
  const hasGrid = lineup.starters.some((p) => p.line != null);
  if (hasGrid) {
    for (const player of lineup.starters) {
      const index = player.line ?? 0;
      (rows[index] ||= []).push(player);
    }
    return rows.filter((row) => row.length > 0);
  }
  // No grid: fall back to the formation string, then to position groups.
  const shape = lineup.shape.length ? lineup.shape : [1, 4, 4, 2];
  let cursor = 0;
  for (const count of shape) {
    const row = lineup.starters.slice(cursor, cursor + count);
    if (row.length) rows.push(row);
    cursor += count;
  }
  if (cursor < lineup.starters.length) rows.push(lineup.starters.slice(cursor));
  return rows;
}

export function buildLineupsResponse(
  matchId: string,
  payload: unknown,
  { via = "server" }: { via?: string } = {},
): LineupsResponse {
  const source = (payload || {}) as HighlightlyLineupsPayload & { data?: HighlightlyLineupsPayload };
  const body = source.homeTeam || source.awayTeam ? source : source.data || {};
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

/** Pull the raw lineups payload out of `{ data: ... }` wrappers and arrays. */
export function extractLineupsPayload(payload: unknown): HighlightlyLineupsPayload | null {
  if (!payload) return null;
  if (Array.isArray(payload)) return extractLineupsPayload(payload[0]);
  const obj = payload as HighlightlyLineupsPayload & { data?: unknown };
  if (obj.homeTeam || obj.awayTeam) return obj as HighlightlyLineupsPayload;
  if (obj.data) return extractLineupsPayload(obj.data);
  return null;
}

/** Bench grouped by role, in pitch order (keepers first). */
export function benchByPosition(lineup: TeamLineup | null): { position: PlayerPosition; players: LineupPlayer[] }[] {
  if (!lineup || !lineup.bench.length) return [];
  const order: PlayerPosition[] = ["Goalkeeper", "Defender", "Midfielder", "Forward", "Unknown"];
  return order
    .map((position) => ({
      position,
      players: lineup.bench.filter((p) => p.position === position),
    }))
    .filter((group) => group.players.length > 0);
}

/* ------------------------------------------------------------------ */
/* Form (derived from recent results)                                  */
/* ------------------------------------------------------------------ */

export type FormResult = "W" | "D" | "L";

export interface TeamForm {
  /** Oldest first, newest last — the order league tables normally show. */
  results: FormResult[];
  /** e.g. "WWDLW" for a compact badge. */
  string: string;
  wins: number;
  draws: number;
  losses: number;
  /** Points from these matches (3/1/0), handy for "last 5" tables. */
  points: number;
}

/**
 * Derive a team's recent form from its finished matches. `matches` may be in
 * any order; each entry needs the home/away names and final score.
 */
export function deriveForm(teamName: string, matches: LiveMatch[], limit = 5): TeamForm {
  const finished = matches
    .filter((m) => m.status === "finished")
    .filter((m) => m.homeTeam === teamName || m.awayTeam === teamName)
    .sort((a, b) => {
      const at = a.kickoff ? new Date(a.kickoff).getTime() : NaN;
      const bt = b.kickoff ? new Date(b.kickoff).getTime() : NaN;
      // Matches without a kick-off time sort first so they never mask a recent
      // result; otherwise oldest -> newest, which is how form is displayed.
      if (Number.isNaN(at) && Number.isNaN(bt)) return 0;
      if (Number.isNaN(at)) return -1;
      if (Number.isNaN(bt)) return 1;
      return at - bt;
    })
    .slice(-limit);

  const results = finished.map<FormResult>((m) => {
    const home = m.homeTeam === teamName;
    const own = home ? m.homeScore : m.awayScore;
    const other = home ? m.awayScore : m.homeScore;
    if (own > other) return "W";
    if (own < other) return "L";
    return "D";
  });

  const wins = results.filter((r) => r === "W").length;
  const draws = results.filter((r) => r === "D").length;
  const losses = results.filter((r) => r === "L").length;

  return {
    results,
    string: results.join(""),
    wins,
    draws,
    losses,
    points: wins * 3 + draws,
  };
}

/**
 * Build a name -> form lookup for every team appearing in a set of matches,
 * so a whole standings table can be annotated in one pass.
 */
export function buildFormIndex(matches: LiveMatch[], limit = 5): Record<string, TeamForm> {
  const names = new Set<string>();
  for (const m of matches) {
    if (m.status !== "finished") continue;
    if (m.homeTeam) names.add(m.homeTeam);
    if (m.awayTeam) names.add(m.awayTeam);
  }
  const index: Record<string, TeamForm> = {};
  for (const name of names) {
    const form = deriveForm(name, matches, limit);
    if (form.results.length) index[name] = form;
  }
  return index;
}

/**
 * Qualification zones, inferred from the table size. Provider data does not
 * label these, so this uses the common European convention: top 4 (or the top
 * 2 in small tables) qualify for continental competition, the last 3 go down.
 */
export function zoneForRank(rank: number, totalRows: number): "champions" | "europa" | "conference" | "relegation" | null {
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
