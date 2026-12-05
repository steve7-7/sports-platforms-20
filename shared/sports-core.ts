/**
 * Provider-agnostic sports data core, shared by every compute environment:
 * the Vite/Express dev server (Node), the browser bundle, and the Supabase
 * Edge Function relay (Deno). Keep this file dependency-free and limited to
 * standard JS + fetch so it runs unchanged everywhere.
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
  /**
   * Which upstream answered. `espn` only ever appears where ESPN is merged in
   * as a supplementary football source; Highlightly remains the primary.
   */
  source: "highlightly" | "espn";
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
 * League shapes that the domestic zone rules describe. Anything else (cups,
 * continental competitions, international tournaments) gets no zones: calling
 * the bottom three of a 36-team Champions League table "relegation" is simply
 * wrong, and there is nowhere to be relegated to.
 */
export interface ZoneContext {
  /** Provider league/competition name, e.g. "Premier League". */
  leagueName?: string;
  /** True when the table has more rows than a domestic league can have. */
  oversized?: boolean;
}

const CUP_NAME_PATTERN =
  /champions league|europa league|conference league|libertadores|sudamericana|copa|cup|coupe|pokal|trophy|super ?cup|supercopa|shield|world cup|euro(?:pean)? championship|copa america|afcon|gold cup|nations league|qualif/i;

/**
 * Qualification zones, inferred from the table. Provider data does not label
 * these, so this uses the common European convention *for domestic leagues
 * only*: top 4 qualify for the Champions League, 5th for the Europa League,
 * 6th for the Conference League, and the last 3 are relegated.
 *
 * When the competition is a cup or a continental league, or the table is far
 * larger than any domestic division, no zone is claimed rather than guessing.
 */
export function zoneForRank(
  rank: number,
  totalRows: number,
  context: ZoneContext = {},
): "champions" | "europa" | "conference" | "relegation" | null {
  // Never label a zone we cannot stand behind.
  if (context.oversized) return null;
  if (context.leagueName && CUP_NAME_PATTERN.test(context.leagueName)) return null;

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

/**
 * A domestic division tops out around 24 teams (Argentina's Primera is 28).
 * Above that the table is a continental league or a group phase, where
 * domestic zone rules do not apply.
 */
export function isOversizedTable(totalRows: number): boolean {
  return totalRows > 24;
}

/** Apply the zone rules to a whole table, using the competition's own name. */
export function zonesForTable(
  rows: StandingsRow[],
  leagueName?: string,
): StandingsRow[] {
  const oversized = isOversizedTable(rows.length);
  return rows.map((row) => ({
    ...row,
    zone: zoneForRank(row.rank, rows.length, { leagueName, oversized }),
  }));
}

/* ------------------------------------------------------------------ */
/* Match statistics                                                    */
/* ------------------------------------------------------------------ */

export type StatUnit = "percent" | "count" | "decimal";

export interface MatchStatRow {
  /** Canonical key, e.g. "possession" or "shotsTotal". */
  key: string;
  /** Provider label, e.g. "Shots on target". */
  label: string;
  home: number;
  away: number;
  unit: StatUnit;
  /** True when the provider sent a 0-1 fraction that was scaled to a %. */
  scaled?: boolean;
  /** True when this row was computed rather than read directly. */
  derived?: boolean;
}

export interface TeamStatsSide {
  id?: string;
  name: string;
  logo?: string;
}

export interface HighlightlyStatItem {
  value?: number | string | null;
  displayName?: string;
}

export interface HighlightlyTeamStatistics {
  team?: { id?: number | string; name?: string; logo?: string; type?: string };
  statistics?: HighlightlyStatItem[];
}

/** Canonical keys, display order and the labels the provider uses for them. */
const STAT_DEFS: Array<{ key: string; label: string; unit: StatUnit; aliases: string[] }> = [
  { key: "possession", label: "Possession", unit: "percent", aliases: ["possession", "ball possession"] },
  { key: "shotsOnTarget", label: "Shots on target", unit: "count", aliases: ["shots on target", "shots on goal"] },
  { key: "shotsOffTarget", label: "Shots off target", unit: "count", aliases: ["shots off target"] },
  { key: "blockedShots", label: "Blocked shots", unit: "count", aliases: ["blocked shots", "shots blocked"] },
  { key: "shotsTotal", label: "Total shots", unit: "count", aliases: ["total shots", "shots", "shots total"] },
  { key: "shotsAccuracy", label: "Shot accuracy", unit: "percent", aliases: ["shots accuracy", "shot accuracy"] },
  { key: "bigChancesCreated", label: "Big chances created", unit: "count", aliases: ["big chances created", "big chances"] },
  { key: "corners", label: "Corners", unit: "count", aliases: ["corners", "corner kicks"] },
  { key: "offsides", label: "Offsides", unit: "count", aliases: ["offsides", "offside"] },
  { key: "fouls", label: "Fouls", unit: "count", aliases: ["fouls", "fouls committed"] },
  { key: "yellowCards", label: "Yellow cards", unit: "count", aliases: ["yellow cards", "yellow card"] },
  { key: "redCards", label: "Red cards", unit: "count", aliases: ["red cards", "red card"] },
  { key: "passesTotal", label: "Passes attempted", unit: "count", aliases: ["passes", "passes total", "total passes"] },
  { key: "passesCompleted", label: "Passes completed", unit: "count", aliases: ["passes completed", "completed passes", "accurate passes", "successful passes", "passes successful", "pass completed"] },
  { key: "passesAccuracy", label: "Pass accuracy", unit: "percent", aliases: ["passes accuracy", "pass accuracy", "passing accuracy", "passes percentage", "passes %"] },
  { key: "keyPasses", label: "Key passes", unit: "count", aliases: ["key passes", "keypasses"] },
  { key: "crosses", label: "Crosses", unit: "count", aliases: ["crosses", "cross"] },
  { key: "expectedGoals", label: "Expected goals (xG)", unit: "decimal", aliases: ["expected goals", "xg"] },
  { key: "expectedAssists", label: "Expected assists (xA)", unit: "decimal", aliases: ["expected assists", "xa"] },
  { key: "tackles", label: "Tackles", unit: "count", aliases: ["tackles", "tackles total"] },
  { key: "interceptions", label: "Interceptions", unit: "count", aliases: ["interceptions"] },
  { key: "clearances", label: "Clearances", unit: "count", aliases: ["clearances"] },
  { key: "aerialDuels", label: "Aerial duels won", unit: "count", aliases: ["aerial duels", "aerials won", "aerial duels won"] },
  { key: "dribbles", label: "Successful dribbles", unit: "count", aliases: ["dribbles", "successful dribbles"] },
  { key: "saves", label: "Goalkeeper saves", unit: "count", aliases: ["goalkeeper saves", "saves"] },
  { key: "throwIns", label: "Throw-ins", unit: "count", aliases: ["throw-ins", "throw ins", "throwins"] },
  { key: "freeKicks", label: "Free kicks", unit: "count", aliases: ["free kicks", "freekicks"] },
  { key: "goalKicks", label: "Goal kicks", unit: "count", aliases: ["goal kicks", "goalkicks"] },
];

function statKeyFor(label: string): { key: string; unit: StatUnit } | null {
  const norm = label.trim().toLowerCase().replace(/\s+/g, " ");
  for (const def of STAT_DEFS) {
    if (def.aliases.includes(norm)) return { key: def.key, unit: def.unit };
  }
  return null;
}

/** Provider percentages arrive either as 0.65 or 65; normalise to 0-100. */
function toPercent(value: number): { value: number; scaled: boolean } {
  // Possession arrives as a 0-1 fraction, but rates such as shot accuracy come
  // already multiplied and may legitimately sit exactly at 1%. Only values that
  // are unambiguously fractions are scaled.
  if (Number.isFinite(value) && value > 0 && value < 1) {
    return { value: Math.round(value * 1000) / 10, scaled: true };
  }
  return { value: Math.round(value * 10) / 10, scaled: false };
}

function readStat(items: HighlightlyStatItem[] | undefined, matcher: (label: string, key: string | null) => boolean): number | null {
  for (const item of items || []) {
    const label = String(item?.displayName ?? "");
    if (!label) continue;
    const numeric = typeof item.value === "number" ? item.value : Number.parseFloat(String(item.value ?? ""));
    if (!Number.isFinite(numeric)) continue;
    if (matcher(label, statKeyFor(label)?.key ?? null)) return numeric;
  }
  return null;
}

/**
 * Normalise `/football/statistics/{matchId}` into display-ready rows.
 *
 * The provider sends one entry per team with `{ displayName, value }` items.
 * Percentages can arrive as fractions (0.65 === 65%) and there is no total
 * shots row, so that is derived from on target + off target + blocked.
 */
export function buildMatchStatistics(
  matchId: string,
  payload: unknown,
  { via = "server", homeName, awayName }: { via?: string; homeName?: string; awayName?: string } = {},
): MatchStatisticsResponse | null {
  const sides = extractStatisticsSides(payload);
  if (!sides.length) return null;

  const homeSide = sides[0];
  const awaySide = sides[1] || sides[0];
  const homeItems = homeSide.statistics || [];
  const awayItems = awaySide.statistics || [];

  const rows: MatchStatRow[] = [];
  const seen = new Set<string>();

  for (const def of STAT_DEFS) {
    const homeRaw = readStat(homeItems, (label) => statKeyFor(label)?.key === def.key);
    const awayRaw = readStat(awayItems, (label) => statKeyFor(label)?.key === def.key);

    // Total shots is usually absent; derive it below once the parts are known.
    if (homeRaw == null && awayRaw == null) continue;
    if (def.key === "shotsTotal" && (seen.has("shotsOnTarget") || seen.has("shotsOffTarget"))) continue;

    let home = homeRaw ?? 0;
    let away = awayRaw ?? 0;
    let scaled = false;

    if (def.unit === "percent") {
      const h = toPercent(home);
      const a = toPercent(away);
      home = h.value;
      away = a.value;
      scaled = h.scaled || a.scaled;
    }

    rows.push({ key: def.key, label: def.label, home, away, unit: def.unit, ...(scaled ? { scaled } : {}) });
    seen.add(def.key);
  }

  // Derive total shots and keep the row in its natural position.
  if (!seen.has("shotsTotal")) {
    const onTarget = rows.find((r) => r.key === "shotsOnTarget");
    const offTarget = rows.find((r) => r.key === "shotsOffTarget");
    const blocked = rows.find((r) => r.key === "blockedShots");
    if (onTarget || offTarget || blocked) {
      const total: MatchStatRow = {
        key: "shotsTotal",
        label: "Total shots",
        home: (onTarget?.home ?? 0) + (offTarget?.home ?? 0) + (blocked?.home ?? 0),
        away: (onTarget?.away ?? 0) + (offTarget?.away ?? 0) + (blocked?.away ?? 0),
        unit: "count",
        derived: true,
      };
      const insertAt = rows.findIndex((r) => r.key === "shotsOffTarget");
      rows.splice(insertAt >= 0 ? insertAt + 1 : rows.length, 0, total);
    }
  }

  // Shot accuracy is rarely sent either; derive it from shots on target.
  if (!seen.has("shotsAccuracy")) {
    const onTarget = rows.find((r) => r.key === "shotsOnTarget");
    const total = rows.find((r) => r.key === "shotsTotal");
    if (onTarget && total && (total.home > 0 || total.away > 0)) {
      const accuracy = (on: number, all: number) => (all > 0 ? Math.round((on / all) * 1000) / 10 : 0);
      rows.push({
        key: "shotsAccuracy",
        label: "Shot accuracy",
        home: accuracy(onTarget.home, total.home),
        away: accuracy(onTarget.away, total.away),
        unit: "percent",
        derived: true,
      });
    }
  }

  // Pass accuracy and passes completed are each derivable from the other pair,
  // and the provider rarely sends both. Resolve them in dependency order:
  // 1) accuracy from completed/attempts, 2) completed from accuracy/attempts,
  // 3) accuracy again, which now chains off a completed count derived in (2).
  const rowFor = (key: string) => rows.find((r) => r.key === key);

  const deriveAccuracy = () => {
    if (rowFor("passesAccuracy")) return;
    const attempts = rowFor("passesTotal");
    const completed = rowFor("passesCompleted");
    if (!attempts || !completed) return;
    if (attempts.home <= 0 && attempts.away <= 0) return;
    const pct = (done: number, all: number) => (all > 0 ? Math.round((done / all) * 1000) / 10 : 0);
    rows.push({
      key: "passesAccuracy",
      label: "Pass accuracy",
      home: pct(completed.home, attempts.home),
      away: pct(completed.away, attempts.away),
      unit: "percent",
      derived: true,
    });
  };

  const deriveCompleted = () => {
    if (rowFor("passesCompleted")) return;
    const attempts = rowFor("passesTotal");
    const accuracy = rowFor("passesAccuracy");
    if (!attempts || !accuracy) return;
    rows.push({
      key: "passesCompleted",
      label: "Passes completed",
      home: Math.round((attempts.home * accuracy.home) / 100),
      away: Math.round((attempts.away * accuracy.away) / 100),
      unit: "count",
      derived: true,
    });
  };

  deriveAccuracy();
  deriveCompleted();
  deriveAccuracy();

  const order = STAT_DEFS.map((d) => d.key);
  rows.sort((a, b) => {
    const ai = order.indexOf(a.key);
    const bi = order.indexOf(b.key);
    return (ai < 0 ? 99 : ai) - (bi < 0 ? 99 : bi);
  });

  return {
    matchId,
    teams: {
      home: {
        id: homeSide.team?.id != null ? String(homeSide.team.id) : undefined,
        name: homeSide.team?.name || homeName || "Home",
        logo: homeSide.team?.logo,
      },
      away: {
        id: awaySide.team?.id != null ? String(awaySide.team.id) : undefined,
        name: awaySide.team?.name || awayName || "Away",
        logo: awaySide.team?.logo,
      },
    },
    rows,
    updatedAt: new Date().toISOString(),
    via,
  };
}

export interface MatchStatisticsResponse {
  matchId: string;
  teams: { home: TeamStatsSide; away: TeamStatsSide };
  /** Ordered, display-ready rows (total shots derived when absent). */
  rows: MatchStatRow[];
  updatedAt: string;
  via: string;
}

/** Pull the per-team statistics array out of the usual provider envelopes. */
export function extractStatisticsSides(payload: unknown): HighlightlyTeamStatistics[] {
  if (!payload) return [];
  if (Array.isArray(payload)) {
    // An array of {team, statistics} entries is the documented shape.
    if (payload.some((entry) => entry && typeof entry === "object" && "statistics" in (entry as object))) {
      return payload as HighlightlyTeamStatistics[];
    }
    return [];
  }
  const obj = payload as { data?: unknown } & HighlightlyTeamStatistics;
  if (obj.data) return extractStatisticsSides(obj.data);
  if (Array.isArray(obj.statistics)) return [obj];
  return [];
}

/* ------------------------------------------------------------------ */
/* Player box score                                                    */
/* ------------------------------------------------------------------ */

export interface BoxScoreStat {
  key: string;
  label: string;
  value: number;
  /** True when the provider sent a percent string like "78.57 %". */
  isRate?: boolean;
  /** Raw provider string for rates, so the UI can show it verbatim. */
  display?: string;
}

export interface BoxScorePlayer {
  id?: number;
  name: string;
  fullName?: string;
  logo?: string;
  /** Provider rating string, e.g. "6.90". */
  matchRating?: number;
  shirtNumber?: number;
  isCaptain: boolean;
  position: string;
  minutesPlayed: number;
  isSubstitute: boolean;
  offsides: number;
  goals: number;
  assists: number;
  shotsOnTarget: number;
  shotsTotal: number;
  passesTotal: number;
  passesCompleted: number;
  passAccuracy?: number;
  keyPasses: number;
  tackles: number;
  interceptions: number;
  duelsWon: number;
  duelsTotal: number;
  dribblesSuccessful: number;
  foulsCommitted: number;
  foulsWon: number;
  yellowCards: number;
  redCards: number;
  saves: number;
  /** Expected goals/assists, when the provider models them. */
  expectedGoals?: number;
  expectedAssists?: number;
  /** Everything else, in provider order, for the expanded view. */
  extra: BoxScoreStat[];
}

export interface BoxScoreTeam {
  id?: string;
  name: string;
  logo?: string;
  players: BoxScorePlayer[];
}

export interface BoxScoreResponse {
  matchId: string;
  home: BoxScoreTeam | null;
  away: BoxScoreTeam | null;
  updatedAt: string;
  via: string;
}

interface RawBoxScoreStats {
  goalsScored?: number;
  goalsSaved?: number;
  goalsConceded?: number;
  assists?: number;
  dribblesTotal?: number;
  dribblesSuccessful?: number;
  dribblesFailed?: number;
  dribbleSuccessRate?: string;
  fouledByOthers?: number;
  fouledOthers?: number;
  tacklesTotal?: number;
  interceptionsTotal?: number;
  duelsTotal?: number;
  duelsWon?: number;
  duelsLost?: number;
  duelSuccessRate?: string;
  cardsRed?: number;
  cardsYellow?: number;
  cardsSecondYellow?: number;
  passesAccuracy?: string;
  passesSuccessful?: number;
  passesFailed?: number;
  passesTotal?: number;
  passesKey?: number;
  penaltiesScored?: number;
  penaltiesMissed?: number;
  penaltiesTotal?: number;
  penaltiesAccuracy?: string;
  shotsOnTarget?: number;
  shotsOffTarget?: number;
  shotsTotal?: number;
  shotsAccuracy?: string;
  expectedGoals?: number;
  expectedAssists?: number;
  expectedGoalsOnTarget?: number;
  expectedGoalsOnTargetConceded?: number;
  expectedGoalsPrevented?: number;
}

interface RawBoxScorePlayer {
  id?: number;
  name?: string;
  fullName?: string;
  logo?: string;
  matchRating?: string | number;
  shirtNumber?: number;
  isCaptain?: boolean;
  position?: string;
  minutesPlayed?: number;
  isSubstitute?: boolean;
  offsides?: number;
  statistics?: RawBoxScoreStats;
}

interface RawBoxScoreTeam {
  id?: number | string;
  name?: string;
  logo?: string;
  players?: RawBoxScorePlayer[];
}

/** "78.57 %" -> 78.57; ignores junk. */
export function parseRate(value?: string | number | null): number | undefined {
  if (value == null) return undefined;
  if (typeof value === "number") return Number.isFinite(value) ? value : undefined;
  const numeric = Number.parseFloat(String(value).replace("%", "").trim());
  return Number.isFinite(numeric) ? numeric : undefined;
}

const BOX_SCORE_LABELS: Record<keyof RawBoxScoreStats, string> = {
  goalsScored: "Goals",
  goalsSaved: "Saves",
  goalsConceded: "Goals conceded",
  assists: "Assists",
  dribblesTotal: "Dribbles attempted",
  dribblesSuccessful: "Dribbles completed",
  dribblesFailed: "Dribbles failed",
  dribbleSuccessRate: "Dribble success",
  fouledByOthers: "Fouled",
  fouledOthers: "Fouls committed",
  tacklesTotal: "Tackles",
  interceptionsTotal: "Interceptions",
  duelsTotal: "Duels",
  duelsWon: "Duels won",
  duelsLost: "Duels lost",
  duelSuccessRate: "Duel success",
  cardsRed: "Red cards",
  cardsYellow: "Yellow cards",
  cardsSecondYellow: "Second yellow",
  passesAccuracy: "Pass accuracy",
  passesSuccessful: "Passes completed",
  passesFailed: "Passes failed",
  passesTotal: "Passes attempted",
  passesKey: "Key passes",
  penaltiesScored: "Penalties scored",
  penaltiesMissed: "Penalties missed",
  penaltiesTotal: "Penalties taken",
  penaltiesAccuracy: "Penalty accuracy",
  shotsOnTarget: "Shots on target",
  shotsOffTarget: "Shots off target",
  shotsTotal: "Shots",
  shotsAccuracy: "Shot accuracy",
  expectedGoals: "Expected goals",
  expectedAssists: "Expected assists",
  expectedGoalsOnTarget: "xG on target",
  expectedGoalsOnTargetConceded: "xGOT conceded",
  expectedGoalsPrevented: "Goals prevented",
};

/** The headline fields promoted onto the player object. */
const PROMOTED: Array<keyof RawBoxScoreStats> = [
  "goalsScored", "assists", "shotsOnTarget", "shotsTotal", "passesTotal",
  "passesSuccessful", "passesKey", "tacklesTotal", "interceptionsTotal",
  "duelsWon", "duelsTotal", "dribblesSuccessful", "fouledOthers", "fouledByOthers",
  "cardsYellow", "cardsRed", "goalsSaved",
];

export function mapBoxScorePlayer(raw: RawBoxScorePlayer): BoxScorePlayer {
  const stats: RawBoxScoreStats = raw.statistics || {};
  const extra: BoxScoreStat[] = [];

  for (const [key, label] of Object.entries(BOX_SCORE_LABELS) as Array<[keyof RawBoxScoreStats, string]>) {
    if (PROMOTED.includes(key)) continue;
    if (key === "cardsSecondYellow" || key === "goalsConceded") {
      /* kept in extra, nothing to promote */
    }
    const value = stats[key];
    if (value == null) continue;
    const isRate = typeof value === "string";
    const numeric = isRate ? parseRate(value as string) : (value as number);
    if (numeric == null || (isRate && numeric === 0 && !String(value).includes("%"))) continue;
    extra.push({
      key,
      label,
      value: numeric,
      ...(isRate ? { isRate: true, display: String(value) } : {}),
    });
  }

  return {
    id: raw.id,
    name: raw.name || "Unknown",
    fullName: raw.fullName,
    logo: raw.logo,
    matchRating: parseRate(raw.matchRating),
    shirtNumber: raw.shirtNumber,
    isCaptain: Boolean(raw.isCaptain),
    position: raw.position || "Unknown",
    minutesPlayed: raw.minutesPlayed ?? 0,
    isSubstitute: Boolean(raw.isSubstitute),
    offsides: raw.offsides ?? 0,
    goals: stats.goalsScored ?? 0,
    assists: stats.assists ?? 0,
    shotsOnTarget: stats.shotsOnTarget ?? 0,
    shotsTotal: stats.shotsTotal ?? 0,
    passesTotal: stats.passesTotal ?? 0,
    passesCompleted: stats.passesSuccessful ?? 0,
    passAccuracy: parseRate(stats.passesAccuracy),
    keyPasses: stats.passesKey ?? 0,
    tackles: stats.tacklesTotal ?? 0,
    interceptions: stats.interceptionsTotal ?? 0,
    duelsWon: stats.duelsWon ?? 0,
    duelsTotal: stats.duelsTotal ?? 0,
    dribblesSuccessful: stats.dribblesSuccessful ?? 0,
    foulsCommitted: stats.fouledOthers ?? 0,
    foulsWon: stats.fouledByOthers ?? 0,
    yellowCards: stats.cardsYellow ?? 0,
    // A second yellow is a sending off, so it counts as a red for display,
    // without double-counting a player who already has a direct red.
    redCards: Math.max(stats.cardsRed ?? 0, (stats.cardsSecondYellow ?? 0) > 0 ? 1 : 0),
    saves: stats.goalsSaved ?? 0,
    ...(typeof stats.expectedGoals === "number" ? { expectedGoals: stats.expectedGoals } : {}),
    ...(typeof stats.expectedAssists === "number" ? { expectedAssists: stats.expectedAssists } : {}),
    extra,
  };
}

function mapBoxScoreTeam(raw?: RawBoxScoreTeam | null, fallbackName?: string): BoxScoreTeam | null {
  // The provider identifies box-score teams by id and players only - no name -
  // so a team with players is valid even when `name` is absent.
  if (!raw || (!raw.name && !raw.players?.length)) return null;
  const players = (raw.players || [])
    .filter((p) => p && (p.name || p.id != null))
    .map(mapBoxScorePlayer)
    // Starters first, then by minutes played, then shirt number.
    .sort((a, b) => {
      if (a.isSubstitute !== b.isSubstitute) return a.isSubstitute ? 1 : -1;
      if (b.minutesPlayed !== a.minutesPlayed) return b.minutesPlayed - a.minutesPlayed;
      return (a.shirtNumber ?? 99) - (b.shirtNumber ?? 99);
    });
  return {
    id: raw.id != null ? String(raw.id) : undefined,
    name: raw.name || fallbackName || "Unknown",
    logo: raw.logo,
    players,
  };
}

/**
 * Normalise `/football/box-score/{matchId}`. The documented shape is an array
 * with the home team first and the away team second; objects with home/away
 * keys are accepted too.
 */
export function buildBoxScore(
  matchId: string,
  payload: unknown,
  { via = "server", homeName, awayName }: { via?: string; homeName?: string; awayName?: string } = {},
): BoxScoreResponse | null {
  const teams = extractBoxScoreTeams(payload);
  if (!teams.length) return null;
  const home = mapBoxScoreTeam(teams[0], homeName);
  const away = mapBoxScoreTeam(teams[1], awayName);
  if (!home && !away) return null;
  // A box score with no players at all is not worth rendering, and treating it
  // as data would hide a snapshot that does have players.
  if (!(home?.players.length || away?.players.length)) return null;
  return {
    matchId,
    home,
    away,
    updatedAt: new Date().toISOString(),
    via,
  };
}

export function extractBoxScoreTeams(payload: unknown): RawBoxScoreTeam[] {
  if (!payload) return [];
  if (Array.isArray(payload)) {
    return payload.filter((t) => t && typeof t === "object") as RawBoxScoreTeam[];
  }
  const obj = payload as { data?: unknown; home?: RawBoxScoreTeam; away?: RawBoxScoreTeam };
  if (obj.data) return extractBoxScoreTeams(obj.data);
  if (obj.home || obj.away) {
    return [obj.home, obj.away].filter((t): t is RawBoxScoreTeam => Boolean(t));
  }
  return [];
}

/* ------------------------------------------------------------------ */
/* Momentum Indicators                                                 */
/* ------------------------------------------------------------------ */

/**
 * Highlightly advertises "momentum" but ships no momentum endpoint - the
 * documented football routes are matches, statistics, events, lineups,
 * standings, last-five-games and head-2-head. Momentum here is therefore
 * DERIVED from four measurable inputs, each of which the API does provide:
 *
 *   1. recent form     - '/football/last-five-games' (per team)
 *   2. head to head    - '/football/head-2-head' (shared record)
 *   3. in-game stats   - '/football/statistics/{matchId}' (once live)
 *   4. in-game events  - '/football/events/{matchId}' (cards, goals, swings)
 *
 * Every contribution is recorded in `factors` with the raw numbers that
 * produced it, so the panel can show its working rather than presenting an
 * unexplained score. Nothing is invented when a source is missing: the
 * factor is simply omitted and the weights re-normalise.
 */
export type MomentumFactorKey = "form" | "venueForm" | "headToHead" | "inGame" | "discipline";

export interface MomentumFactor {
  key: MomentumFactorKey;
  label: string;
  /** Signed contribution: positive favours home, negative favours away. */
  contribution: number;
  /** Human-readable justification, e.g. "W W D W L". */
  detail: string;
}

export interface MomentumSide {
  /** 0-100, where 50 is dead level. The pair always sums to 100. */
  score: number;
  formPoints: number;
  formString: string;
  goalsFor: number;
  goalsAgainst: number;
  /** Lead (+/-) over the other side, in momentum points. */
  edge: number;
}

export interface MomentumResponse {
  matchId: string;
  home: MomentumSide;
  away: MomentumSide;
  factors: MomentumFactor[];
  /** Which inputs were available; drives the "sources" chips in the UI. */
  sources: { form: boolean; headToHead: boolean; inGame: boolean };
  /** 0-100 confidence in the reading, based on how much data fed it. */
  confidence: number;
  /** Short verdict, e.g. "Tottenham have the edge". */
  verdict: string;
  updatedAt: string;
  via: string;
}

/** One finished fixture, normalised from either provider endpoint. */
export interface RecentResult {
  id?: string;
  date?: string;
  homeTeamId?: string;
  awayTeamId?: string;
  homeTeam: string;
  awayTeam: string;
  homeScore: number;
  awayScore: number;
  league?: string;
}

/** Weights are relative, not absolute: missing factors re-normalise. */
const MOMENTUM_WEIGHTS: Record<MomentumFactorKey, number> = {
  form: 30,
  venueForm: 10,
  headToHead: 15,
  inGame: 35,
  discipline: 10,
};

/**
 * Pull finished fixtures out of the provider's array of match records. Both
 * `last-five-games` and `head-2-head` use this shape.
 */
export function parseRecentResults(payload: unknown): RecentResult[] {
  const rows = Array.isArray(payload)
    ? payload
    : Array.isArray((payload as { data?: unknown })?.data)
      ? ((payload as { data: unknown[] }).data)
      : [];
  const out: RecentResult[] = [];
  for (const raw of rows) {
    const row = raw as Record<string, any>;
    if (!row || typeof row !== "object") continue;
    const home = row.homeTeam;
    const away = row.awayTeam;
    if (!home?.name && !away?.name) continue;
    const score = row.state?.score?.current;
    const [hs, as] = String(score ?? "")
      .match(/\d+/g)
      ?.map((n: string) => Number.parseInt(n, 10)) ?? [0, 0];
    out.push({
      id: row.id != null ? String(row.id) : undefined,
      date: row.date,
      homeTeamId: home?.id != null ? String(home.id) : undefined,
      awayTeamId: away?.id != null ? String(away.id) : undefined,
      homeTeam: home?.name || "Unknown",
      awayTeam: away?.name || "Unknown",
      homeScore: Number.isFinite(hs) ? hs : 0,
      awayScore: Number.isFinite(as) ? as : 0,
      league: row.league?.name,
    });
  }
  return out;
}

/** Points (3/1/0) for one team in one fixture, from that team's perspective. */
function pointsFor(result: RecentResult, teamId: string | undefined, teamName: string): 0 | 1 | 3 {
  if (!result || typeof result !== "object") return 1;
  const isHome = teamId ? result.homeTeamId === teamId : result.homeTeam === teamName;
  const own = isHome ? result.homeScore : result.awayScore;
  const other = isHome ? result.awayScore : result.homeScore;
  if (own > other) return 3;
  if (own < other) return 0;
  return 1;
}

function goalsForAgainst(result: RecentResult, teamId: string | undefined, teamName: string) {
  if (!result || typeof result !== "object") return { for: 0, against: 0 };
  const isHome = teamId ? result.homeTeamId === teamId : result.homeTeam === teamName;
  return isHome
    ? { for: result.homeScore, against: result.awayScore }
    : { for: result.awayScore, against: result.homeScore };
}

/**
 * Form momentum: recent points-per-game mapped onto the factor's weight.
 * A perfect 15/15 season start maxes the factor; 0 points floors it.
 */
function formMomentum(results: RecentResult[], teamId: string | undefined, teamName: string) {
  const valid = (results ?? []).filter((r) => r && typeof r === "object");
  if (!valid.length) return null;
  const points = valid.map((r) => pointsFor(r, teamId, teamName));
  const total = points.reduce<number>((sum, p) => sum + p, 0);
  const max = valid.length * 3;
  const ratio = max > 0 ? total / max : 0.5;
  const goals = valid.reduce(
    (acc, r) => {
      const g = goalsForAgainst(r, teamId, teamName);
      return { for: acc.for + g.for, against: acc.against + g.against };
    },
    { for: 0, against: 0 },
  );
  const string = points.map((p) => (p === 3 ? "W" : p === 1 ? "D" : "L")).join("");
  return { ratio, points: total, string, goals, count: valid.length };
}

/**
 * In-game momentum from match statistics. Uses the same normalised rows the
 * statistics panel shows, weighted toward the measures that actually indicate
 * pressure (shots, xG, corners, territory) rather than raw possession.
 */
function inGameMomentum(rows: MatchStatRow[] | undefined) {
  if (!rows?.length) return null;
  const pick = (key: string) => rows.find((r) => r.key === key);
  const pair = (key: string, weight: number) => {
    const row = pick(key);
    if (!row) return null;
    const total = row.home + row.away;
    if (total <= 0) return null;
    // -1 (away dominant) .. +1 (home dominant)
    return { value: (row.home - row.away) / total, weight, label: row.label };
  };

  const parts = [
    pair("expectedGoals", 3),
    pair("shotsOnTarget", 3),
    pair("shotsTotal", 2),
    pair("corners", 1.5),
    pair("possession", 1),
    pair("bigChancesCreated", 2),
  ].filter((p): p is { value: number; weight: number; label: string } => Boolean(p));

  if (!parts.length) return null;
  const weightSum = parts.reduce((sum, p) => sum + p.weight, 0);
  const value = parts.reduce((sum, p) => sum + p.value * p.weight, 0) / weightSum;
  return { value, drivers: parts.map((p) => p.label) };
}

/**
 * Discipline: a red card swings momentum hard against the offending side.
 * Returns -1 .. +1 where negative means the away team is the beneficiary.
 */
function disciplineMomentum(events: MatchEvent[] | undefined, homeTeam: string) {
  if (!events?.length) return null;
  let value = 0;
  let reds = 0;
  for (const e of events) {
    if (e.type === "redCard") {
      reds += 1;
      value += e.side === "home" ? -0.5 : 0.5;
    } else if (e.type === "goal" || e.type === "penalty") {
      // A goal is the strongest single momentum event; own goals invert it.
      value += e.side === "home" ? 0.35 : -0.35;
    } else if (e.type === "ownGoal") {
      value += e.side === "home" ? -0.35 : 0.35;
    }
  }
  if (!reds && !value) return null;
  return { value: Math.max(-1, Math.min(1, value)), reds };
}

export interface MomentumInputs {
  matchId: string;
  homeTeam: string;
  awayTeam: string;
  homeTeamId?: string;
  awayTeamId?: string;
  homeRecent?: RecentResult[];
  awayRecent?: RecentResult[];
  headToHead?: RecentResult[];
  statistics?: MatchStatRow[];
  events?: MatchEvent[];
  via?: string;
}

/**
 * Build the momentum reading. Factors that have no data are skipped and the
 * remaining weights are rescaled, so a panel with only form data still
 * produces a meaningful 50/50 split rather than a fake precision.
 */
export function buildMomentum(inputs: MomentumInputs): MomentumResponse {
  const { matchId, homeTeam, awayTeam, homeTeamId, awayTeamId } = inputs;

  const homeForm = formMomentum(inputs.homeRecent || [], homeTeamId, homeTeam);
  const awayForm = formMomentum(inputs.awayRecent || [], awayTeamId, awayTeam);
  const inGame = inGameMomentum(inputs.statistics);
  const discipline = disciplineMomentum(inputs.events, homeTeam);

  // Head to head, measured from the home team's perspective.
  let h2h: { value: number; detail: string } | null = null;
  if (inputs.headToHead?.length) {
    let homeWins = 0;
    let awayWins = 0;
    let draws = 0;
    for (const r of inputs.headToHead) {
      if (!r || typeof r !== "object") continue;
      const p = pointsFor(r, homeTeamId, homeTeam);
      if (p === 3) homeWins += 1;
      else if (p === 0) awayWins += 1;
      else draws += 1;
    }
    const total = homeWins + awayWins + draws;
    // Draws pull the reading toward level.
    h2h = {
      value: total > 0 ? (homeWins - awayWins) / total : 0,
      detail: `${homeWins}W ${draws}D ${awayWins}L in ${total}`,
    };
  }

  const factors: MomentumFactor[] = [];
  const add = (key: MomentumFactorKey, label: string, signed: number, detail: string) => {
    factors.push({ key, label, contribution: round1(signed * MOMENTUM_WEIGHTS[key]), detail });
  };

  // Form factor: compare the two form ratios directly.
  if (homeForm && awayForm) {
    const diff = homeForm.ratio - awayForm.ratio;
    add(
      "form",
      "Recent form",
      diff,
      `${homeTeam} ${homeForm.string} · ${awayTeam} ${awayForm.string}`,
    );
  }

  // Venue form: how the home side has done at home and the away side away.
  const homeAtHome = (inputs.homeRecent || []).filter(
    (r) => r && typeof r === "object" && (homeTeamId ? r.homeTeamId === homeTeamId : r.homeTeam === homeTeam),
  );
  const awayAway = (inputs.awayRecent || []).filter(
    (r) => r && typeof r === "object" && (awayTeamId ? r.awayTeamId === awayTeamId : r.awayTeam === awayTeam),
  );
  const homeVenue = formMomentum(homeAtHome, homeTeamId, homeTeam);
  const awayVenue = formMomentum(awayAway, awayTeamId, awayTeam);
  if (homeVenue && awayVenue) {
    add(
      "venueForm",
      "Venue form",
      homeVenue.ratio - awayVenue.ratio,
      `${homeTeam} at home ${homeVenue.string} · ${awayTeam} away ${awayVenue.string}`,
    );
  }

  if (h2h) add("headToHead", "Head to head", h2h.value, h2h.detail);
  if (inGame) {
    const n = inGame.drivers.length;
    add("inGame", "In-game pressure", inGame.value, `${n} live measures`);
  }
  if (discipline) {
    add(
      "discipline",
      "Cards & goals",
      discipline.value,
      discipline.reds ? `${discipline.reds} red card${discipline.reds > 1 ? "s" : ""}` : "goal swing",
    );
  }

  const net = factors.reduce((sum, f) => sum + f.contribution, 0);
  // Squash with tanh so extreme inputs saturate toward -50/+50 instead of
  // running away: a side can never claim literally 100% of momentum.
  const homeScore = round1(50 + 50 * Math.tanh(net / 45));
  const awayScore = round1(100 - homeScore);

  const available = {
    form: Boolean(homeForm && awayForm),
    headToHead: Boolean(h2h),
    inGame: Boolean(inGame),
  };
  // Confidence: how many of the three primary inputs fed the reading.
  const confidence = Math.round(
    ((Number(available.form) * 1 + Number(available.headToHead) * 1 + Number(available.inGame) * 1) / 3) * 100,
  );

  // The verdict threshold widens as confidence drops, so a thin lead built on
  // one factor does not read as a firm call. At full confidence 4 points
  // separates the sides; with nothing to go on it takes 10.
  const lead = homeScore - 50;
  const threshold = 4 + (1 - confidence / 100) * 6;
  const verdict =
    Math.abs(lead) < threshold
      ? "Level pegging"
      : lead > 0
        ? `${homeTeam} have the edge`
        : `${awayTeam} have the edge`;

  return {
    matchId,
    home: {
      score: homeScore,
      formPoints: homeForm?.points ?? 0,
      formString: homeForm?.string ?? "",
      goalsFor: homeForm?.goals.for ?? 0,
      goalsAgainst: homeForm?.goals.against ?? 0,
      edge: round1(lead),
    },
    away: {
      score: awayScore,
      formPoints: awayForm?.points ?? 0,
      formString: awayForm?.string ?? "",
      goalsFor: awayForm?.goals.for ?? 0,
      goalsAgainst: awayForm?.goals.against ?? 0,
      edge: round1(-lead),
    },
    factors,
    sources: available,
    confidence,
    verdict,
    updatedAt: new Date().toISOString(),
    via: inputs.via || "server",
  };
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

/* ------------------------------------------------------------------ */
/* Players                                                             */
/* ------------------------------------------------------------------ */

/** One row of the provider's player search: ids come from here, nothing else. */
export interface PlayerSearchHit {
  id: string;
  name: string;
  fullName?: string;
  logo?: string;
}

export interface PlayerSearchResponse {
  query?: string;
  players: PlayerSearchHit[];
  total?: number;
  via?: string;
}

export interface PlayerProfile {
  fullName?: string;
  birthDate?: string;
  birthPlace?: string;
  citizenship?: string;
  height?: string;
  foot?: string;
  positionMain?: string;
  positionSecondary?: string;
  club?: string;
  joinedAt?: string;
  contractExpiry?: string;
  latestContractExtension?: string;
}

export interface PlayerTransfer {
  to: string;
  from: string;
  type: string;
  season?: string;
  transferDate?: string;
  fee?: string;
  marketValue?: string;
}

export interface PlayerMarketValue {
  recordedDate?: string;
  club?: string;
  value?: number;
  age?: number;
  currency?: string;
}

export interface PlayerInjury {
  reason?: string;
  season?: string;
  fromDate?: string;
  toDate?: string;
  missedGames?: number;
  absentDurationInDays?: number;
}

export interface PlayerSeasonRow {
  club: string;
  type?: string;
  league?: string;
  season?: string;
  goals: number;
  assists: number;
  ownGoals: number;
  redCards: number;
  cleanSheets: number;
  gamesPlayed: number;
  yellowCards: number;
  goalsConceded: number;
  minutesPlayed: number;
  substitutedIn: number;
  substitutedOut: number;
  penaltiesScored: number;
  secondYellowCards: number;
}

export interface PlayerCareerRow extends Omit<PlayerSeasonRow, "type" | "league" | "season"> {}

/** Season totals across every competition in the feed. */
export interface PlayerTotals {
  goals: number;
  assists: number;
  gamesPlayed: number;
  minutesPlayed: number;
  yellowCards: number;
  redCards: number;
  cleanSheets: number;
  penaltiesScored: number;
  ownGoals: number;
}

export interface PlayerResponse {
  id: string;
  name: string;
  fullName?: string;
  logo?: string;
  profile?: PlayerProfile;
  transfers: PlayerTransfer[];
  marketValue: PlayerMarketValue[];
  injuries: PlayerInjury[];
  /** Season-by-season, competition-by-competition. */
  seasons: PlayerSeasonRow[];
  /** One row per club, career to date. */
  career: PlayerCareerRow[];
  totals?: PlayerTotals;
  updatedAt: string;
  via?: string;
}

function num(value: unknown, fallback = 0): number {
  const n = typeof value === "number" ? value : Number.parseFloat(String(value ?? ""));
  return Number.isFinite(n) ? n : fallback;
}

function str(value: unknown): string | undefined {
  if (value == null) return undefined;
  const s = String(value).trim();
  return s.length ? s : undefined;
}

/** Provider returns this endpoint either wrapped in `{data}` or bare. */
function rowsOf(raw: unknown): unknown[] {
  if (Array.isArray(raw)) return raw;
  if (raw && typeof raw === "object") {
    const data = (raw as { data?: unknown }).data;
    if (Array.isArray(data)) return data;
  }
  return [];
}

export function parsePlayerSearch(raw: unknown, query?: string): PlayerSearchResponse {
  const players: PlayerSearchHit[] = [];
  for (const row of rowsOf(raw)) {
    if (!row || typeof row !== "object") continue;
    const r = row as Record<string, unknown>;
    if (r.id == null) continue;
    const name = str(r.name) ?? str(r.fullName);
    if (!name) continue;
    players.push({
      id: String(r.id),
      name,
      fullName: str(r.fullName),
      logo: str(r.logo),
    });
  }

  const wrapped = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : null;
  const pagination = (wrapped?.pagination ?? null) as { totalCount?: unknown } | null;

  return {
    query,
    players,
    total: pagination && pagination.totalCount != null ? num(pagination.totalCount) : players.length,
  };
}

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

/**
 * The provider is inconsistent: the summary route sends `DD/MM/YYYY`, the
 * transfer rows send `MMM D, YYYY`, and the statistics rows send `YY/YY`
 * season labels. Normalise dates to ISO so sorting and display agree.
 */
export function normalisePlayerDate(value: unknown): string | undefined {
  const raw = str(value);
  if (!raw) return undefined;

  // DD/MM/YYYY or D/M/YY
  const slashed = raw.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4}|\d{2})$/);
  if (slashed) {
    const day = Number.parseInt(slashed[1], 10);
    const month = Number.parseInt(slashed[2], 10);
    let year = Number.parseInt(slashed[3], 10);
    if (slashed[3].length === 2) year += year > 70 ? 1900 : 2000;
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    }
  }

  // MMM D, YYYY  (e.g. "Sep 18, 2024")
  const named = raw.match(/^([A-Za-z]{3,})[a-z]*\s+(\d{1,2}),?\s+(\d{4})$/);
  if (named) {
    const month = MONTHS.indexOf(named[1].slice(0, 3).toLowerCase()) + 1;
    if (month > 0) {
      const day = Number.parseInt(named[2], 10);
      return `${named[3]}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    }
  }

  // DD.MM.YYYY (injury rows use this)
  const dotted = raw.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/);
  if (dotted) {
    const day = Number.parseInt(dotted[1], 10);
    const month = Number.parseInt(dotted[2], 10);
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return `${dotted[3]}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    }
  }

  return raw;
}

function parseTransfer(row: Record<string, unknown>): PlayerTransfer | null {
  const to = str(row.to);
  const from = str(row.from);
  if (!to || !from) return null;
  return {
    to,
    from,
    type: str(row.type) ?? "transfer",
    season: str(row.season),
    transferDate: normalisePlayerDate(row.transferDate),
    fee: str(row.fee),
    marketValue: str(row.marketValue),
  };
}

function parseSeasonRow(row: Record<string, unknown>): PlayerSeasonRow | null {
  const club = str(row.club);
  if (!club) return null;
  return {
    club,
    type: str(row.type),
    league: str(row.league),
    season: str(row.season),
    goals: num(row.goals),
    assists: num(row.assists),
    ownGoals: num(row.ownGoals),
    redCards: num(row.redCards),
    cleanSheets: num(row.cleanSheets),
    gamesPlayed: num(row.gamesPlayed),
    yellowCards: num(row.yellowCards),
    goalsConceded: num(row.goalsConceded),
    minutesPlayed: num(row.minutesPlayed),
    substitutedIn: num(row.substitutedIn),
    substitutedOut: num(row.substitutedOut),
    penaltiesScored: num(row.penaltiesScored),
    secondYellowCards: num(row.secondYellowCards),
  };
}

/**
 * Sum the season rows into career totals. Kept separate from the per-club
 * rows because a player can appear for two clubs in one season (loan), and
 * summing clubs is the only way to total a career correctly.
 */
function sumTotals(seasons: PlayerSeasonRow[]): PlayerTotals | undefined {
  if (!seasons.length) return undefined;
  return seasons.reduce<PlayerTotals>(
    (acc, r) => ({
      goals: acc.goals + r.goals,
      assists: acc.assists + r.assists,
      gamesPlayed: acc.gamesPlayed + r.gamesPlayed,
      minutesPlayed: acc.minutesPlayed + r.minutesPlayed,
      yellowCards: acc.yellowCards + r.yellowCards,
      redCards: acc.redCards + r.redCards,
      cleanSheets: acc.cleanSheets + r.cleanSheets,
      penaltiesScored: acc.penaltiesScored + r.penaltiesScored,
      ownGoals: acc.ownGoals + r.ownGoals,
    }),
    {
      goals: 0,
      assists: 0,
      gamesPlayed: 0,
      minutesPlayed: 0,
      yellowCards: 0,
      redCards: 0,
      cleanSheets: 0,
      penaltiesScored: 0,
      ownGoals: 0,
    },
  );
}

/**
 * The summary (profile/transfers/market value/injuries) and the statistics
 * (seasons/per club) are two different provider routes. Merge both into one
 * payload so the page makes a single request.
 */
/**
 * The detail routes answer with an array, but the provider has been seen to
 * return the object on its own. Accept both rather than rendering a blank page.
 */
function firstObject(raw: unknown): Record<string, unknown> | null {
  const row = rowsOf(raw)[0];
  if (row && typeof row === "object" && !Array.isArray(row)) return row as Record<string, unknown>;
  if (raw && typeof raw === "object" && !Array.isArray(raw)) {
    const obj = raw as Record<string, unknown>;
    // A bare payload is only usable if it looks like the thing we asked for.
    if (!Array.isArray(obj.data) && (obj.profile || obj.perCompetition || obj.id != null)) return obj;
  }
  return null;
}

export function buildPlayerResponse(
  id: string,
  summaryRaw: unknown,
  statsRaw: unknown,
  options: { via?: string } = {},
): PlayerResponse | null {
  const summary = firstObject(summaryRaw);
  const stats = firstObject(statsRaw);

  if (!summary && !stats) return null;

  const profileRaw = (summary?.profile ?? null) as Record<string, unknown> | null;
  const positionRaw = (profileRaw?.position ?? null) as Record<string, unknown> | null;
  const clubRaw = (profileRaw?.club ?? null) as Record<string, unknown> | null;

  const profile: PlayerProfile | undefined = profileRaw
    ? {
        fullName: str(profileRaw.fullName),
        birthDate: normalisePlayerDate(profileRaw.birthDate),
        birthPlace: str(profileRaw.birthPlace),
        citizenship: str(profileRaw.citizenship),
        height: str(profileRaw.height),
        foot: str(profileRaw.foot),
        positionMain: str(positionRaw?.main),
        positionSecondary: str(positionRaw?.secondary),
        club: str(clubRaw?.current),
        joinedAt: normalisePlayerDate(clubRaw?.joinedAt),
        contractExpiry: normalisePlayerDate(clubRaw?.contractExpiry),
        latestContractExtension: normalisePlayerDate(clubRaw?.latestContractExtension),
      }
    : undefined;

  const transfers = Array.isArray(summary?.transfers)
    ? (summary!.transfers as unknown[])
        .filter((r): r is Record<string, unknown> => Boolean(r) && typeof r === "object")
        .map(parseTransfer)
        .filter((t): t is PlayerTransfer => Boolean(t))
    : [];

  const marketValue = Array.isArray(summary?.marketValue)
    ? (summary!.marketValue as unknown[])
        .filter((r): r is Record<string, unknown> => Boolean(r) && typeof r === "object")
        .map((r) => ({
          recordedDate: normalisePlayerDate(r.recordedDate),
          club: str(r.club),
          value: r.value != null ? num(r.value) : undefined,
          age: r.age != null ? num(r.age) : undefined,
          currency: str(r.currency),
        }))
        // Provider sends newest first; a value trend reads oldest -> newest.
        .sort((a, b) => String(a.recordedDate ?? "").localeCompare(String(b.recordedDate ?? "")))
    : [];

  const injuries = Array.isArray(summary?.injuries)
    ? (summary!.injuries as unknown[])
        .filter((r): r is Record<string, unknown> => Boolean(r) && typeof r === "object")
        .map((r) => ({
          reason: str(r.reason),
          season: str(r.season),
          fromDate: normalisePlayerDate(r.fromDate),
          toDate: normalisePlayerDate(r.toDate),
          missedGames: r.missedGames != null ? num(r.missedGames) : undefined,
          absentDurationInDays: r.absentDurationInDays != null ? num(r.absentDurationInDays) : undefined,
        }))
    : [];

  const seasons = Array.isArray(stats?.perCompetition)
    ? (stats!.perCompetition as unknown[])
        .filter((r): r is Record<string, unknown> => Boolean(r) && typeof r === "object")
        .map(parseSeasonRow)
        .filter((r): r is PlayerSeasonRow => Boolean(r))
    : [];

  const career = Array.isArray(stats?.perClub)
    ? (stats!.perClub as unknown[])
        .filter((r): r is Record<string, unknown> => Boolean(r) && typeof r === "object")
        .map(parseSeasonRow)
        .filter((r): r is PlayerSeasonRow => Boolean(r))
    : [];

  return {
    id,
    name: str(summary?.name) ?? str(stats?.name) ?? `Player ${id}`,
    fullName: str(summary?.fullName) ?? str(stats?.fullName),
    logo: str(summary?.logo) ?? str(stats?.logo),
    profile,
    transfers,
    marketValue,
    injuries,
    seasons,
    career,
    totals: sumTotals(seasons),
    updatedAt: new Date().toISOString(),
    via: options.via,
  };
}

/* ------------------------------------------------------------------ */
/* Basketball                                                          */
/* ------------------------------------------------------------------ */
//
// Basketball is a separate provider namespace (/basketball/*) with its own
// shapes: no draws, no points column, and scores that are strings in
// "home - away" form, broken down by quarter. Nothing here reuses the
// football types, because sharing them would smuggle football assumptions
// (points for a win, goal difference, qualification zones) into a sport
// where they do not mean the same thing.

export type BasketballResult = "W" | "L";

export interface BasketballCountry {
  code: string;
  name: string;
  logo?: string;
}

export interface BasketballLeague {
  id: string;
  name: string;
  logo?: string;
  country?: BasketballCountry;
  countryCode?: string;
  /** Most recent season the provider has data for. */
  season?: number;
  seasons: number[];
}

export interface BasketballLeaguesResponse {
  leagues: BasketballLeague[];
  total: number;
  count: number;
  limit: number;
  offset: number;
  via?: string;
}

/** A quarter, or overtime, in "home - away" form. */
export interface BasketballPeriod {
  label: string;
  home: number;
  away: number;
}

export interface BasketballMatch {
  id: string;
  homeTeam: string;
  awayTeam: string;
  homeTeamId?: string;
  awayTeamId?: string;
  homeTeamLogo?: string;
  awayTeamLogo?: string;
  homeScore: number;
  awayScore: number;
  /** Provider state, e.g. "Finished", "Third quarter". */
  state: string;
  /** Normalised: live | finished | upcoming | postponed | cancelled | unknown. */
  status: "live" | "finished" | "upcoming" | "postponed" | "cancelled" | "unknown";
  /** True when the game went past regulation. */
  overtime: boolean;
  periods: BasketballPeriod[];
  /** Current period clock, when live. */
  clock?: number;
  league?: string;
  leagueId?: string;
  season?: number;
  country?: string;
  countryCode?: string;
  stage?: string;
  week?: string;
  kickoff?: string;
  date?: string;
  time?: string;
}

export interface BasketballMatchesResponse {
  matches: BasketballMatch[];
  count: number;
  liveCount: number;
  date?: string;
  timezone?: string;
  updatedAt: string;
  via?: string;
}

export interface BasketballStandingsRow {
  rank: number;
  team: { id: string; name: string; logo?: string };
  played: number;
  wins: number;
  losses: number;
  /** Basketball tables are ranked by win percentage, not points. */
  winPercentage: number;
  scoredPoints: number;
  receivedPoints: number;
  /** Average margin per game; positive means they outscore opponents. */
  pointDifferential: number;
  pointsPerGame?: number;
  pointsAllowedPerGame?: number;
  /** Recent results, oldest first. Basketball has no draws. */
  form?: BasketballResult[];
  formString?: string;
  formDerived?: boolean;
}

export interface BasketballStandingsGroup {
  name: string;
  rows: BasketballStandingsRow[];
}

export interface BasketballStandingsResponse {
  league: { id: string; name: string; logo?: string; season?: number };
  groups: BasketballStandingsGroup[];
  updatedAt: string;
  via?: string;
}

/* ----------------------------- parsing ----------------------------- */

const BASKETBALL_MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

function bballStr(value: unknown): string | undefined {
  if (value == null) return undefined;
  const s = String(value).trim();
  return s.length ? s : undefined;
}

function bballNum(value: unknown, fallback = 0): number {
  const n = typeof value === "number" ? value : Number.parseFloat(String(value ?? ""));
  return Number.isFinite(n) ? n : fallback;
}

/** Provider rows arrive either bare or wrapped in `{data}`. */
function bballRows(raw: unknown): unknown[] {
  if (Array.isArray(raw)) return raw;
  if (raw && typeof raw === "object") {
    const data = (raw as { data?: unknown }).data;
    if (Array.isArray(data)) return data;
  }
  return [];
}

function bballRound1(n: number): number {
  return Math.round(n * 10) / 10;
}

/**
 * Scores arrive as "105 - 104". Parse both sides; a missing or malformed score
 * means the game has not started, which is 0-0 rather than an error.
 */
export function parseBasketballScore(value: unknown): [number, number] {
  const parts = String(value ?? "").match(/\d+/g);
  if (!parts || parts.length === 0) return [0, 0];
  const home = Number.parseInt(parts[0], 10);
  const away = parts.length > 1 ? Number.parseInt(parts[1], 10) : 0;
  return [Number.isFinite(home) ? home : 0, Number.isFinite(away) ? away : 0];
}

export function mapBasketballStatus(description?: string): BasketballMatch["status"] {
  switch ((description || "").trim().toLowerCase()) {
    case "first quarter":
    case "second quarter":
    case "third quarter":
    case "fourth quarter":
    case "over time":
    case "break time":
    case "half time":
    case "in progress":
    case "suspended":
      return "live";
    case "finished":
    case "finished after over time":
    case "awarded":
      return "finished";
    case "not started":
    case "to be announced":
      return "upcoming";
    case "postponed":
      return "postponed";
    case "cancelled":
    case "canceled":
    case "abandoned":
      return "cancelled";
    default: {
      // The provider phrases states loosely ("Finished after OT", "Ended",
      // "1st quarter"). Fall back to matching keywords so a wording change
      // upstream does not silently downgrade a game to "unknown".
      const t = (description || "").trim().toLowerCase();
      if (/^(finished|ended|final)\b/.test(t)) return "finished";
      if (/^(cancelled|canceled|abandoned)\b/.test(t)) return "cancelled";
      if (/^postponed\b/.test(t)) return "postponed";
      if (/(quarter|half|break|over\s*time|overtime|^ot\b|in progress|suspended|interrupted)/.test(t)) return "live";
      if (/(not started|to be announced|scheduled|upcoming)/.test(t)) return "upcoming";
      return "unknown";
    }
  }
}

function bballFormatDate(date: Date, timezone: string, opts: Intl.DateTimeFormatOptions): string {
  try {
    return new Intl.DateTimeFormat("en-US", { timeZone: timezone, ...opts }).format(date);
  } catch {
    return "";
  }
}

/** Build the quarter-by-quarter list, skipping periods that carry no score. */
export function parseBasketballPeriods(score: EnvBasketballScore | undefined): BasketballPeriod[] {
  if (!score) return [];
  const periods: BasketballPeriod[] = [];
  const push = (label: string, raw: unknown) => {
    if (raw == null || String(raw).trim() === "") return;
    const [home, away] = parseBasketballScore(raw);
    // A quarter nobody scored in is legitimately 0-0; an empty string is not.
    periods.push({ label, home, away });
  };
  push("Q1", score.q1);
  push("Q2", score.q2);
  push("Q3", score.q3);
  push("Q4", score.q4);
  push("OT", score.overTime);
  return periods;
}

interface EnvBasketballScore {
  current?: string;
  q1?: string;
  q2?: string;
  q3?: string;
  q4?: string;
  overTime?: string;
}

interface EnvBasketballMatch {
  id?: number | string;
  week?: string;
  stage?: string;
  date?: string;
  country?: { code?: string; name?: string; logo?: string };
  awayTeam?: { id?: number | string; logo?: string; name?: string };
  homeTeam?: { id?: number | string; logo?: string; name?: string };
  league?: { id?: number | string; season?: number; name?: string; logo?: string };
  state?: { description?: string; clock?: number; score?: EnvBasketballScore };
}

export function mapBasketballMatch(raw: EnvBasketballMatch, timezone = "UTC"): BasketballMatch {
  const state = raw.state?.description || "Unknown";
  const [homeScore, awayScore] = parseBasketballScore(raw.state?.score?.current);
  const kickoff = raw.date ? new Date(raw.date) : null;
  const valid = kickoff && !Number.isNaN(kickoff.getTime());

  return {
    id: raw.id != null ? String(raw.id) : `${raw.homeTeam?.name}-${raw.awayTeam?.name}-${raw.date}`,
    homeTeam: raw.homeTeam?.name || "Unknown",
    awayTeam: raw.awayTeam?.name || "Unknown",
    homeTeamId: raw.homeTeam?.id != null ? String(raw.homeTeam.id) : undefined,
    awayTeamId: raw.awayTeam?.id != null ? String(raw.awayTeam.id) : undefined,
    homeTeamLogo: raw.homeTeam?.logo,
    awayTeamLogo: raw.awayTeam?.logo,
    homeScore,
    awayScore,
    state,
    status: mapBasketballStatus(state),
    overtime: Boolean(raw.state?.score?.overTime && String(raw.state.score.overTime).trim() !== ""),
    periods: parseBasketballPeriods(raw.state?.score),
    clock: typeof raw.state?.clock === "number" ? raw.state.clock : undefined,
    league: raw.league?.name,
    leagueId: raw.league?.id != null ? String(raw.league.id) : undefined,
    season: raw.league?.season,
    country: raw.country?.name,
    countryCode: raw.country?.code,
    stage: bballStr(raw.stage),
    week: bballStr(raw.week),
    kickoff: raw.date,
    date: valid ? bballFormatDate(kickoff, timezone, { month: "short", day: "numeric" }) : undefined,
    time: valid ? bballFormatDate(kickoff, timezone, { hour: "2-digit", minute: "2-digit", hour12: false }) : undefined,
  };
}

/** Live games first, then upcoming, then finished — the order a scoreboard wants. */
export function sortBasketballMatches(matches: BasketballMatch[]): BasketballMatch[] {
  const order: Record<BasketballMatch["status"], number> = {
    live: 0,
    upcoming: 1,
    unknown: 2,
    postponed: 3,
    cancelled: 4,
    finished: 5,
  };
  return [...matches].sort((a, b) => {
    const diff = (order[a.status] ?? 9) - (order[b.status] ?? 9);
    if (diff !== 0) return diff;
    return String(a.kickoff ?? "").localeCompare(String(b.kickoff ?? ""));
  });
}

export function buildBasketballMatches(
  raw: unknown,
  options: { date?: string; timezone?: string; via?: string } = {},
): BasketballMatchesResponse {
  const timezone = options.timezone || "UTC";
  const matches = bballRows(raw)
    .filter((m): m is EnvBasketballMatch => Boolean(m) && typeof m === "object" && Boolean((m as EnvBasketballMatch).homeTeam || (m as EnvBasketballMatch).awayTeam))
    .map((m) => mapBasketballMatch(m, timezone));

  const sorted = sortBasketballMatches(matches);
  return {
    matches: sorted,
    count: sorted.length,
    liveCount: sorted.filter((m) => m.status === "live").length,
    date: options.date,
    timezone,
    updatedAt: new Date().toISOString(),
    via: options.via,
  };
}

export function mapBasketballLeague(raw: unknown): BasketballLeague | null {
  if (!raw || typeof raw !== "object") return null;
  const row = raw as Record<string, unknown>;
  if (row.id == null) return null;
  const name = bballStr(row.name);
  if (!name) return null;

  const seasonsRaw = Array.isArray(row.seasons) ? row.seasons : [];
  const seasons = seasonsRaw
    .map((s) => (s && typeof s === "object" ? bballNum((s as { season?: unknown }).season, Number.NaN) : Number.NaN))
    .filter((n) => Number.isFinite(n))
    .sort((a, b) => b - a);

  const country = row.country as { code?: unknown; name?: unknown; logo?: unknown } | undefined;

  return {
    id: String(row.id),
    name,
    logo: bballStr(row.logo),
    country: country
      ? {
          code: bballStr(country.code) ?? "",
          name: bballStr(country.name) ?? "",
          logo: bballStr(country.logo),
        }
      : undefined,
    countryCode: bballStr(country?.code),
    season: seasons[0],
    seasons,
  };
}

export function buildBasketballLeagues(
  raw: unknown,
  options: { limit?: number; offset?: number; via?: string } = {},
): BasketballLeaguesResponse {
  const leagues = bballRows(raw)
    .map(mapBasketballLeague)
    .filter((l): l is BasketballLeague => Boolean(l));

  const wrapped = raw && typeof raw === "object" ? (raw as { pagination?: { totalCount?: unknown } }) : null;
  const limit = options.limit ?? leagues.length;
  const offset = options.offset ?? 0;

  return {
    leagues,
    total: wrapped?.pagination?.totalCount != null ? bballNum(wrapped.pagination.totalCount) : leagues.length,
    count: leagues.length,
    limit,
    offset,
    via: options.via,
  };
}

export function mapBasketballCountries(raw: unknown): BasketballCountry[] {
  const out: BasketballCountry[] = [];
  for (const row of bballRows(raw)) {
    if (!row || typeof row !== "object") continue;
    const r = row as Record<string, unknown>;
    const code = bballStr(r.code);
    const name = bballStr(r.name);
    if (!code || !name) continue;
    out.push({ code, name, logo: bballStr(r.logo) });
  }
  return out.sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * Win percentage, the ranking basis in basketball. A team that has not played
 * has no percentage; returning 0 keeps the sort stable without inventing a
 * perfect record.
 */
export function basketballWinPercentage(wins: number, played: number): number {
  if (!Number.isFinite(played) || played <= 0) return 0;
  return Math.round((wins / played) * 1000) / 10;
}

/** Form from a team's finished games, most recent first, as W/L. */
export function buildBasketballFormIndex(matches: BasketballMatch[], length = 5): Record<string, BasketballResult[]> {
  const byTeam = new Map<string, BasketballMatch[]>();

  for (const match of matches) {
    if (match.status !== "finished") continue;
    for (const team of [match.homeTeam, match.awayTeam]) {
      if (!team || team === "Unknown") continue;
      const list = byTeam.get(team) ?? [];
      list.push(match);
      byTeam.set(team, list);
    }
  }

  const index: Record<string, BasketballResult[]> = {};
  for (const [team, list] of byTeam) {
    const sorted = [...list].sort((a, b) => String(b.kickoff ?? "").localeCompare(String(a.kickoff ?? "")));
    const form = sorted.slice(0, length).map((m) => {
      const isHome = m.homeTeam === team;
      const own = isHome ? m.homeScore : m.awayScore;
      const other = isHome ? m.awayScore : m.homeScore;
      return own > other ? ("W" as const) : ("L" as const);
    });
    if (form.length) index[team] = form.reverse();
  }
  return index;
}

export function buildBasketballStandings(
  leagueId: string,
  season: string,
  raw: unknown,
  options: { via?: string; formIndex?: Record<string, BasketballResult[]> } = {},
): BasketballStandingsResponse {
  const wrapped = (raw && typeof raw === "object" ? raw : {}) as {
    league?: { id?: unknown; name?: unknown; logo?: unknown; season?: unknown };
    groups?: Array<{ name?: unknown; standings?: unknown[] }>;
  };

  const groups: BasketballStandingsGroup[] = (wrapped.groups || []).map((group) => {
    const rows: BasketballStandingsRow[] = (group.standings || [])
      .filter((row): row is Record<string, unknown> => Boolean(row) && typeof row === "object")
      .map((row) => {
        const team = (row.team ?? {}) as { id?: unknown; name?: unknown; logo?: unknown };
        const wins = bballNum(row.wins);
        const losses = bballNum(row.loses);
        const played = row.gamesPlayed != null ? bballNum(row.gamesPlayed) : wins + losses;
        const scored = bballNum(row.scoredPoints);
        const received = bballNum(row.receivedPoints);
        const name = bballStr(team.name) ?? "Unknown";
        const derived = options.formIndex?.[name];

        return {
          rank: bballNum(row.position),
          team: {
            id: team.id != null ? String(team.id) : "",
            name,
            logo: bballStr(team.logo),
          },
          played,
          wins,
          losses,
          winPercentage: basketballWinPercentage(wins, played),
          scoredPoints: scored,
          receivedPoints: received,
          pointDifferential: played > 0 ? bballRound1((scored - received) / played) : 0,
          pointsPerGame: played > 0 ? bballRound1(scored / played) : undefined,
          pointsAllowedPerGame: played > 0 ? bballRound1(received / played) : undefined,
          ...(derived && derived.length
            ? { form: derived, formString: derived.join(""), formDerived: true }
            : {}),
        };
      })
      // The provider usually sorts already; make the ranking explicit because
      // basketball tables are ordered by win percentage, not by points.
      .sort((a, b) => (a.rank || 999) - (b.rank || 999));

    return { name: bballStr(group.name) ?? "Standings", rows };
  });

  const leagueName = bballStr(wrapped.league?.name) ?? "League";

  return {
    league: {
      id: leagueId,
      name: leagueName,
      logo: bballStr(wrapped.league?.logo),
      season: wrapped.league?.season != null ? bballNum(wrapped.league.season) : Number.parseInt(season, 10) || undefined,
    },
    groups,
    updatedAt: new Date().toISOString(),
    via: options.via,
  };
}

/* ------------------------------------------------------------------ */
/* Basketball match detail, form, head to head and team statistics     */
/* ------------------------------------------------------------------ */
//
// These feeds all return bare arrays rather than the `{data:[...]}` envelope
// the list routes use, so every normaliser below accepts both and never trusts
// the wrapper. Kept in this file so the basketball mappers stay together and
// share the score/state parsing above.

/** One provider statistic, e.g. `Field Goals` → 30. */
export interface BasketballStat {
  label: string;
  value: number;
}

export interface BasketballTeamStats {
  team: { id?: string; name: string; logo?: string };
  stats: BasketballStat[];
}

export interface BasketballPrediction {
  kind: "prematch" | "live";
  type?: string;
  modelType?: string;
  generatedAt?: string;
  description?: string;
  /** Percentages exactly as sent, e.g. "30.22%". Basketball has no draws. */
  home?: string;
  away?: string;
}

export interface BasketballNewsItem {
  title: string;
  url: string;
  image?: string;
  publishedAt?: string;
}

export interface BasketballMatchExtras {
  venue?: { name?: string; city?: string; country?: string; capacity?: number };
  forecast?: { status?: string; temperature?: string };
  predictions: BasketballPrediction[];
  news: BasketballNewsItem[];
}

export interface BasketballMatchDetailResponse {
  match: BasketballMatch;
  extras: BasketballMatchExtras;
  /** Both teams, home first, with whatever metrics the provider publishes. */
  statistics: BasketballTeamStats[];
  updatedAt: string;
  via?: string;
}

/** A game from one team's point of view, used by form and head to head. */
export interface BasketballFormGame {
  match: BasketballMatch;
  /** True when the team in question was the home side. */
  home: boolean;
  teamScore: number;
  opponentScore: number;
  opponent: string;
  opponentLogo?: string;
  result: BasketballResult;
}

export interface BasketballFormResponse {
  teamId: string;
  teamName?: string;
  games: BasketballFormGame[];
  /** Oldest first, the order a form strip reads. */
  form: BasketballResult[];
  record: { wins: number; losses: number };
  updatedAt: string;
  via?: string;
}

export interface BasketballHeadToHeadResponse {
  teams: { one: string; two: string };
  games: BasketballFormGame[];
  /** Wins per side across the returned meetings, from team one's view. */
  summary: { one: number; two: number; meetings: number };
  updatedAt: string;
  via?: string;
}

export interface BasketballStatRecord {
  played: number;
  wins: number;
  losses: number;
  scored: number;
  received: number;
  winPercentage: number;
  pointsPerGame?: number;
  pointsAllowedPerGame?: number;
  pointDifferential: number;
}

export interface BasketballTeamSeasonStats {
  leagueId?: string;
  leagueName?: string;
  season?: number;
  total: BasketballStatRecord;
  home?: BasketballStatRecord;
  away?: BasketballStatRecord;
}

export interface BasketballTeamResponse {
  team: { id: string; name: string; logo?: string };
  seasons: BasketballTeamSeasonStats[];
  updatedAt: string;
  via?: string;
}

function bballRecord(raw: unknown): Record<string, unknown> | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  return raw as Record<string, unknown>;
}

function bballOptionalNumber(value: unknown): number | undefined {
  if (value == null || value === "") return undefined;
  const n = typeof value === "number" ? value : Number.parseFloat(String(value));
  return Number.isFinite(n) ? n : undefined;
}

/**
 * Statistics arrive as `[{displayName, value}]`; a few feeds send an object map
 * instead, and values are occasionally numeric strings. Accept all three.
 */
export function mapBasketballStats(raw: unknown): BasketballStat[] {
  const out: BasketballStat[] = [];

  if (Array.isArray(raw)) {
    for (const item of raw) {
      const row = bballRecord(item);
      if (!row) continue;
      const label = bballStr(row.displayName) ?? bballStr(row.name) ?? bballStr(row.type);
      const value = bballOptionalNumber(row.value);
      if (!label || value == null) continue;
      out.push({ label, value });
    }
    return out;
  }

  const record = bballRecord(raw);
  if (record) {
    for (const [label, value] of Object.entries(record)) {
      const n = bballOptionalNumber(value);
      if (n != null) out.push({ label, value: n });
    }
  }

  return out;
}

/** Per-team statistics. `order` puts the home side first, as the score reads. */
export function mapBasketballTeamStats(raw: unknown, order: string[] = []): BasketballTeamStats[] {
  const mapped: BasketballTeamStats[] = [];

  for (const item of bballRows(raw)) {
    const row = bballRecord(item);
    if (!row) continue;
    const team = bballRecord(row.team);
    const name = bballStr(team?.name);
    if (!name) continue;
    mapped.push({
      team: {
        id: team?.id != null ? String(team.id) : undefined,
        name,
        logo: bballStr(team?.logo),
      },
      stats: mapBasketballStats(row.statistics ?? row.stats),
    });
  }

  if (order.length === 0) return mapped;

  // Anything unmatched keeps the provider's order after the named teams.
  const rank = (name: string) => {
    const i = order.findIndex((n) => n.toLowerCase() === name.toLowerCase());
    return i === -1 ? order.length : i;
  };
  return [...mapped].sort((a, b) => rank(a.team.name) - rank(b.team.name));
}

export function mapBasketballPredictions(raw: unknown): BasketballPrediction[] {
  const block = bballRecord(raw);
  if (!block) return [];

  const out: BasketballPrediction[] = [];
  const push = (kind: BasketballPrediction["kind"], list: unknown) => {
    for (const item of bballRows(list)) {
      const row = bballRecord(item);
      if (!row) continue;
      const probs = bballRecord(row.probabilities);
      out.push({
        kind,
        type: bballStr(row.type),
        modelType: bballStr(row.modelType),
        generatedAt: bballStr(row.generatedAt),
        description: bballStr(row.description),
        home: bballStr(probs?.home),
        away: bballStr(probs?.away),
      });
    }
  };

  push("prematch", block.prematch);
  push("live", block.live);
  return out;
}

export function mapBasketballNews(raw: unknown): BasketballNewsItem[] {
  const out: BasketballNewsItem[] = [];
  for (const item of bballRows(raw)) {
    const row = bballRecord(item);
    if (!row) continue;
    const title = bballStr(row.title);
    const url = bballStr(row.url);
    if (!title || !url) continue;
    out.push({ title, url, image: bballStr(row.image), publishedAt: bballStr(row.datePublished) });
  }
  return out;
}

/**
 * Venue capacity and temperatures arrive as strings ("20827", "11.97°C").
 * Capacity is parsed so the UI can format it; the temperature is kept verbatim
 * because its unit comes with it.
 */
export function mapBasketballExtras(raw: unknown): BasketballMatchExtras {
  const row = bballRecord(raw);
  const venue = bballRecord(row?.venue);
  const forecast = bballRecord(row?.forecast);
  const capacity = bballOptionalNumber(venue?.capacity);

  const mappedVenue =
    venue && (bballStr(venue.name) || bballStr(venue.city) || bballStr(venue.country))
      ? {
          name: bballStr(venue.name),
          city: bballStr(venue.city),
          country: bballStr(venue.country),
          capacity: capacity != null ? Math.round(capacity) : undefined,
        }
      : undefined;

  const mappedForecast =
    forecast && (bballStr(forecast.status) || bballStr(forecast.temperature))
      ? { status: bballStr(forecast.status), temperature: bballStr(forecast.temperature) }
      : undefined;

  return {
    venue: mappedVenue,
    forecast: mappedForecast,
    predictions: mapBasketballPredictions(row?.predictions),
    news: mapBasketballNews(row?.news),
  };
}

export function buildBasketballMatchDetail(
  matchId: string,
  raw: unknown,
  options: { timezone?: string; via?: string; statistics?: unknown } = {},
): BasketballMatchDetailResponse | null {
  // Accepted shapes, in order: an array (the list routes), `{ data: [...] }`,
  // and the `{ match: {...} }` envelope this function itself returns — the last
  // one is what a saved `basketball-match-<id>` snapshot contains, so a capture
  // can be rebuilt identically to the live answer.
  const envelope = bballRecord(raw);
  const wrapped = envelope && typeof envelope.match === "object" ? bballRecord(envelope.match) : null;
  const first = wrapped ?? bballRecord(bballRows(raw)[0]) ?? envelope;
  if (!first || (!first.homeTeam && !first.awayTeam)) return null;

  const match = mapBasketballMatch(first as unknown as EnvBasketballMatch, options.timezone || "UTC");

  return {
    match,
    extras: mapBasketballExtras(first),
    statistics: mapBasketballTeamStats(options.statistics ?? first.statistics, [match.homeTeam, match.awayTeam]),
    updatedAt: new Date().toISOString(),
    via: options.via,
  };
}

/**
 * Finished meetings involving one team, from that team's point of view.
 * Games it did not play, and games that are not finished, are dropped rather
 * than guessed at.
 */
export function basketballGamesForTeam(
  matches: BasketballMatch[],
  teamId: string,
  limit = 5,
): BasketballFormGame[] {
  const games: BasketballFormGame[] = [];

  for (const match of matches) {
    const home = match.homeTeamId === teamId;
    const away = match.awayTeamId === teamId;
    if (home === away) continue; // neither, or (impossible) both
    if (match.status !== "finished") continue;

    const teamScore = home ? match.homeScore : match.awayScore;
    const opponentScore = home ? match.awayScore : match.homeScore;

    games.push({
      match,
      home,
      teamScore,
      opponentScore,
      opponent: home ? match.awayTeam : match.homeTeam,
      opponentLogo: home ? match.awayTeamLogo : match.homeTeamLogo,
      result: teamScore > opponentScore ? "W" : "L",
    });
  }

  // `games` is newest-first here. Keep the most recent `limit`, then present
  // them oldest-first, which is the order a form strip is read in.
  games.sort((a, b) => String(b.match.kickoff ?? "").localeCompare(String(a.match.kickoff ?? "")));
  const recent = games.slice(0, Math.max(1, limit));
  const ordered = [...recent].reverse();
  return ordered;
}

export function buildBasketballForm(
  teamId: string,
  raw: unknown,
  options: { timezone?: string; via?: string; teamName?: string; limit?: number } = {},
): BasketballFormResponse {
  const matches = bballRows(raw)
    .map((row) => (bballRecord(row) ? mapBasketballMatch(row as unknown as EnvBasketballMatch, options.timezone || "UTC") : null))
    .filter((m): m is BasketballMatch => Boolean(m));

  const games = basketballGamesForTeam(matches, teamId, options.limit ?? 5);
  const form = games.map((g) => g.result);
  const latest = games[games.length - 1];
  const teamName =
    options.teamName ??
    (latest ? (latest.match.homeTeamId === teamId ? latest.match.homeTeam : latest.match.awayTeam) : undefined);

  return {
    teamId,
    teamName,
    games,
    form,
    record: {
      wins: form.filter((r) => r === "W").length,
      losses: form.filter((r) => r === "L").length,
    },
    updatedAt: new Date().toISOString(),
    via: options.via,
  };
}

export function buildBasketballHeadToHead(
  teamIdOne: string,
  teamIdTwo: string,
  raw: unknown,
  options: { timezone?: string; via?: string; limit?: number; teamOneName?: string; teamTwoName?: string } = {},
): BasketballHeadToHeadResponse {
  const matches = bballRows(raw)
    .map((row) => (bballRecord(row) ? mapBasketballMatch(row as unknown as EnvBasketballMatch, options.timezone || "UTC") : null))
    .filter((m): m is BasketballMatch => Boolean(m));

  // Only meetings between exactly these two sides count. The provider may
  // return either side as home, and the pair order is meant to be symmetric.
  const pair = new Set([teamIdOne, teamIdTwo]);
  const meetings = matches.filter(
    (m) =>
      m.homeTeamId &&
      m.awayTeamId &&
      m.homeTeamId !== m.awayTeamId &&
      pair.has(m.homeTeamId) &&
      pair.has(m.awayTeamId),
  );

  meetings.sort((a, b) => String(b.kickoff ?? "").localeCompare(String(a.kickoff ?? "")));
  const recent = meetings.slice(0, options.limit ?? 10);

  // Report from team one's perspective so the strip and the summary agree.
  const games: BasketballFormGame[] = recent.map((match) => {
    const home = match.homeTeamId === teamIdOne;
    const teamScore = home ? match.homeScore : match.awayScore;
    const opponentScore = home ? match.awayScore : match.homeScore;
    return {
      match,
      home,
      teamScore,
      opponentScore,
      opponent: home ? match.awayTeam : match.homeTeam,
      opponentLogo: home ? match.awayTeamLogo : match.homeTeamLogo,
      result: teamScore > opponentScore ? "W" : "L",
    };
  });

  const oneWins = games.filter((g) => g.result === "W").length;
  const latest = recent[0];

  return {
    teams: {
      one:
        options.teamOneName ??
        (latest ? (latest.homeTeamId === teamIdOne ? latest.homeTeam : latest.awayTeam) : teamIdOne),
      two:
        options.teamTwoName ??
        (latest ? (latest.homeTeamId === teamIdTwo ? latest.homeTeam : latest.awayTeam) : teamIdTwo),
    },
    games,
    summary: { one: oneWins, two: games.length - oneWins, meetings: games.length },
    updatedAt: new Date().toISOString(),
    via: options.via,
  };
}

/**
 * Team totals arrive nested as `{games:{played,wins,loses}, points:{scored,received}}`.
 * Derived per-game figures match the standings table so a team shows the same
 * numbers wherever it appears.
 */
export function mapBasketballStatRecord(raw: unknown): BasketballStatRecord {
  const row = bballRecord(raw);
  const games = bballRecord(row?.games);
  const points = bballRecord(row?.points);

  const wins = bballNum(games?.wins);
  const losses = bballNum(games?.loses);
  const played = bballOptionalNumber(games?.played) ?? wins + losses;
  const scored = bballNum(points?.scored);
  const received = bballNum(points?.received);

  return {
    played,
    wins,
    losses,
    scored,
    received,
    winPercentage: played > 0 ? bballRound1((wins / played) * 100) : 0,
    pointsPerGame: played > 0 ? bballRound1(scored / played) : undefined,
    pointsAllowedPerGame: played > 0 ? bballRound1(received / played) : undefined,
    pointDifferential: played > 0 ? bballRound1((scored - received) / played) : 0,
  };
}

export function buildBasketballTeam(
  teamId: string,
  raw: unknown,
  options: { via?: string; teamName?: string; teamLogo?: string } = {},
): BasketballTeamResponse {
  const seasons: BasketballTeamSeasonStats[] = [];

  for (const item of bballRows(raw)) {
    const row = bballRecord(item);
    if (!row) continue;
    const total = bballRecord(row.total);
    if (!total) continue;
    seasons.push({
      leagueId: row.leagueId != null ? String(row.leagueId) : undefined,
      leagueName: bballStr(row.leagueName),
      season: bballOptionalNumber(row.season),
      total: mapBasketballStatRecord(total),
      home: row.home ? mapBasketballStatRecord(row.home) : undefined,
      away: row.away ? mapBasketballStatRecord(row.away) : undefined,
    });
  }

  // Most recent season first, so the headline figures are current.
  seasons.sort((a, b) => (b.season ?? 0) - (a.season ?? 0));

  return {
    team: { id: teamId, name: options.teamName ?? "Team", logo: options.teamLogo },
    seasons,
    updatedAt: new Date().toISOString(),
    via: options.via,
  };
}


/* ------------------------------------------------------------------ */
/* American football (NFL / NCAA FBS)                                  */
/* ------------------------------------------------------------------ */
//
// Third provider namespace, and its own shapes again: four quarters plus up
// to two overtime periods, ties are legal in the NFL, and the clock counts
// down inside a period rather than up through a half. Reusing the football
// or basketball types would carry assumptions (points for a draw, running
// clock) that are wrong here, so this mirrors the basketball section: map
// the provider rows into one normalised shape, then build every derived view
// from it.

export type AmericanFootballResult = "W" | "L" | "T";

/** One quarter or overtime period, in "home - away" form. */
export interface AmericanFootballPeriod {
  label: string;
  home: number;
  away: number;
}

export interface AmericanFootballTeam {
  id?: string;
  name: string;
  /** Short code such as "CIN" or "KC". */
  abbreviation?: string;
  logo?: string;
}

export interface AmericanFootballMatch {
  id: string;
  homeTeam: string;
  awayTeam: string;
  homeTeamId?: string;
  awayTeamId?: string;
  homeTeamLogo?: string;
  awayTeamLogo?: string;
  homeAbbreviation?: string;
  awayAbbreviation?: string;
  homeScore: number;
  awayScore: number;
  /** Provider state, e.g. "In progress", "Finished". */
  state: string;
  /** Normalised: live | finished | upcoming | postponed | cancelled | unknown. */
  status: "live" | "finished" | "upcoming" | "postponed" | "cancelled" | "unknown";
  /** True when the game went to overtime. */
  overtime: boolean;
  periods: AmericanFootballPeriod[];
  /** Period number currently being played, when live. */
  period?: number;
  /** Provider clock, in seconds remaining in the period. */
  clock?: number;
  /** "NFL" or a college conference — the leagueType filter upstream. */
  leagueType?: string;
  /** Display name for the competition, e.g. "NFL". */
  league?: string;
  season?: number;
  /** Provider round label, e.g. "Super Bowl" or "Week 12". */
  round?: string;
  kickoff?: string;
  date?: string;
  time?: string;
  venue?: string;
  city?: string;
  /** Short provider state summary, e.g. "Final". */
  report?: string;
}

export interface AmericanFootballMatchesResponse {
  matches: AmericanFootballMatch[];
  count: number;
  liveCount: number;
  date?: string;
  timezone?: string;
  updatedAt: string;
  via?: string;
}

export interface AmericanFootballStandingsRow {
  rank: number;
  team: AmericanFootballTeam;
  wins: number;
  losses: number;
  ties: number;
  played: number;
  /** NFL regular-season win percentage; a tie counts as half a win. */
  winPercentage: number;
  pointsFor?: number;
  pointsAgainst?: number;
  pointDifferential?: number;
  /** Streak text from the provider, e.g. "W3". */
  streak?: string;
  division?: string;
  conference?: string;
  /** Recent results, oldest first. NFL games can end in a tie. */
  form?: AmericanFootballResult[];
}

export interface AmericanFootballStandingsGroup {
  name: string;
  rows: AmericanFootballStandingsRow[];
}

export interface AmericanFootballStandingsResponse {
  leagueType: string;
  season?: number;
  groups: AmericanFootballStandingsGroup[];
  updatedAt: string;
  via?: string;
}

/* ----------------------------- parsing ----------------------------- */

function afStr(value: unknown): string | undefined {
  if (value == null) return undefined;
  const s = String(value).trim();
  return s.length ? s : undefined;
}

function afNum(value: unknown, fallback = 0): number {
  const n = typeof value === "number" ? value : Number.parseFloat(String(value ?? ""));
  return Number.isFinite(n) ? n : fallback;
}

/** Provider rows arrive bare, wrapped in `{data}`, or nested under `matches`. */
function afRows(raw: unknown): unknown[] {
  if (Array.isArray(raw)) return raw;
  if (raw && typeof raw === "object") {
    const obj = raw as { data?: unknown; matches?: unknown };
    if (Array.isArray(obj.data)) return obj.data;
    if (Array.isArray(obj.matches)) return obj.matches;
  }
  return [];
}

/**
 * Scores arrive as "24 - 17". An absent score means the game has not kicked
 * off, which is 0-0 rather than an error — the status carries that meaning.
 */
export function parseAmericanFootballScore(value: unknown): [number, number] {
  const parts = String(value ?? "").match(/\d+/g);
  if (!parts || parts.length === 0) return [0, 0];
  const home = Number.parseInt(parts[0], 10);
  const away = parts.length > 1 ? Number.parseInt(parts[1], 10) : 0;
  return [Number.isFinite(home) ? home : 0, Number.isFinite(away) ? away : 0];
}

export function mapAmericanFootballStatus(description?: string): AmericanFootballMatch["status"] {
  const t = (description || "").trim().toLowerCase();
  switch (t) {
    case "scheduled":
      return "upcoming";
    case "in progress":
    case "end period":
    case "half time":
    case "suspended":
      return "live";
    case "finished":
      return "finished";
    case "postponed":
      return "postponed";
    case "cancelled":
    case "canceled":
    case "abandoned":
      return "cancelled";
    default: {
      // The provider phrases states loosely; match keywords so a wording
      // change upstream does not silently downgrade a live game.
      if (/^(finished|final|ended)\b/.test(t)) return "finished";
      if (/^(cancelled|canceled|abandoned)\b/.test(t)) return "cancelled";
      if (/^postponed\b/.test(t)) return "postponed";
      if (/(progress|period|half|quarter|overtime|\bot\b|suspended|interrupted|delay)/.test(t)) return "live";
      if (/(scheduled|not started|to be announced|upcoming)/.test(t)) return "upcoming";
      return "unknown";
    }
  }
}

function afFormatDate(date: Date, timezone: string, opts: Intl.DateTimeFormatOptions): string {
  try {
    return new Intl.DateTimeFormat("en-US", { timeZone: timezone, ...opts }).format(date);
  } catch {
    return "";
  }
}

/** Quarter-by-quarter list, skipping periods that carry no score. */
export function parseAmericanFootballPeriods(
  score: EnvAmericanFootballScore | undefined,
): AmericanFootballPeriod[] {
  if (!score) return [];
  const periods: AmericanFootballPeriod[] = [];
  const push = (label: string, raw: unknown) => {
    if (raw == null || String(raw).trim() === "") return;
    const [home, away] = parseAmericanFootballScore(raw);
    periods.push({ label, home, away });
  };
  push("Q1", score.firstPeriod);
  push("Q2", score.secondPeriod);
  push("Q3", score.thirdPeriod);
  push("Q4", score.fourthPeriod);
  push("OT", score.firstOvertimePeriod);
  push("2OT", score.secondOvertimePeriod);
  return periods;
}

interface EnvAmericanFootballScore {
  current?: string;
  firstPeriod?: string;
  secondPeriod?: string;
  thirdPeriod?: string;
  fourthPeriod?: string;
  firstOvertimePeriod?: string;
  secondOvertimePeriod?: string;
}

interface EnvAmericanFootballTeam {
  id?: number | string;
  logo?: string;
  name?: string;
  displayName?: string;
  abbreviation?: string;
}

interface EnvAmericanFootballMatch {
  id?: number | string;
  round?: string;
  date?: string;
  /** Upstream this is a plain string such as "NFL". */
  league?: string;
  season?: number;
  awayTeam?: EnvAmericanFootballTeam;
  homeTeam?: EnvAmericanFootballTeam;
  state?: {
    description?: string;
    period?: number;
    clock?: number;
    score?: EnvAmericanFootballScore;
    report?: string;
  };
  venue?: { city?: string; name?: string; state?: string };
}

export function mapAmericanFootballMatch(
  raw: EnvAmericanFootballMatch,
  timezone = "UTC",
): AmericanFootballMatch {
  const state = raw.state?.description || "Unknown";
  const [homeScore, awayScore] = parseAmericanFootballScore(raw.state?.score?.current);
  const kickoff = raw.date ? new Date(raw.date) : null;
  const valid = kickoff && !Number.isNaN(kickoff.getTime());
  const periods = parseAmericanFootballPeriods(raw.state?.score);

  // displayName is the human form ("Cincinnati Bengals"); name is the short
  // one. Prefer the full name for the scoreboard, keep the code for badges.
  const homeName = raw.homeTeam?.displayName || raw.homeTeam?.name || "Unknown";
  const awayName = raw.awayTeam?.displayName || raw.awayTeam?.name || "Unknown";

  return {
    id: raw.id != null ? String(raw.id) : `${homeName}-${awayName}-${raw.date}`,
    homeTeam: homeName,
    awayTeam: awayName,
    homeTeamId: raw.homeTeam?.id != null ? String(raw.homeTeam.id) : undefined,
    awayTeamId: raw.awayTeam?.id != null ? String(raw.awayTeam.id) : undefined,
    homeTeamLogo: raw.homeTeam?.logo,
    awayTeamLogo: raw.awayTeam?.logo,
    homeAbbreviation: afStr(raw.homeTeam?.abbreviation),
    awayAbbreviation: afStr(raw.awayTeam?.abbreviation),
    homeScore,
    awayScore,
    state,
    status: mapAmericanFootballStatus(state),
    overtime: periods.some((p) => p.label.includes("OT")),
    periods,
    period: typeof raw.state?.period === "number" ? raw.state.period : undefined,
    clock: typeof raw.state?.clock === "number" ? raw.state.clock : undefined,
    leagueType: afStr(raw.league),
    league: afStr(raw.league),
    season: typeof raw.season === "number" ? raw.season : undefined,
    round: afStr(raw.round),
    kickoff: raw.date,
    date: valid ? afFormatDate(kickoff, timezone, { month: "short", day: "numeric" }) : undefined,
    time: valid
      ? afFormatDate(kickoff, timezone, { hour: "2-digit", minute: "2-digit", hour12: false })
      : undefined,
    venue: afStr(raw.venue?.name),
    city: afStr(raw.venue?.city),
    report: afStr(raw.state?.report),
  };
}

/** Live first, then upcoming, then finished — the order a scoreboard wants. */
export function sortAmericanFootballMatches(
  matches: AmericanFootballMatch[],
): AmericanFootballMatch[] {
  const order: Record<AmericanFootballMatch["status"], number> = {
    live: 0,
    upcoming: 1,
    unknown: 2,
    postponed: 3,
    cancelled: 4,
    finished: 5,
  };
  return [...matches].sort((a, b) => {
    const diff = (order[a.status] ?? 9) - (order[b.status] ?? 9);
    if (diff !== 0) return diff;
    return String(a.kickoff ?? "").localeCompare(String(b.kickoff ?? ""));
  });
}

export function buildAmericanFootballMatches(
  raw: unknown,
  options: { date?: string; timezone?: string; via?: string } = {},
): AmericanFootballMatchesResponse {
  const timezone = options.timezone || "UTC";
  const matches = afRows(raw)
    .filter(
      (m): m is EnvAmericanFootballMatch =>
        Boolean(m) &&
        typeof m === "object" &&
        Boolean((m as EnvAmericanFootballMatch).homeTeam || (m as EnvAmericanFootballMatch).awayTeam),
    )
    .map((m) => mapAmericanFootballMatch(m, timezone));

  const sorted = sortAmericanFootballMatches(matches);
  return {
    matches: sorted,
    count: sorted.length,
    liveCount: sorted.filter((m) => m.status === "live").length,
    date: options.date,
    timezone,
    updatedAt: new Date().toISOString(),
    via: options.via,
  };
}

/**
 * Win percentage, the NFL ranking basis. A tie counts as half a win, which is
 * how the league computes it; a team that has not played has no percentage.
 */
export function americanFootballWinPercentage(wins: number, losses: number, ties: number): number {
  const played = wins + losses + ties;
  if (!Number.isFinite(played) || played <= 0) return 0;
  return Math.round(((wins + ties / 2) / played) * 1000) / 10;
}

/** Form from a team's finished games, most recent first, as W/L/T. */
export function buildAmericanFootballFormIndex(
  matches: AmericanFootballMatch[],
  length = 5,
): Record<string, AmericanFootballResult[]> {
  const byTeam = new Map<string, AmericanFootballMatch[]>();

  for (const match of matches) {
    if (match.status !== "finished") continue;
    for (const team of [match.homeTeam, match.awayTeam]) {
      if (!team || team === "Unknown") continue;
      const list = byTeam.get(team) ?? [];
      list.push(match);
      byTeam.set(team, list);
    }
  }

  const index: Record<string, AmericanFootballResult[]> = {};
  for (const [team, list] of byTeam) {
    const sorted = [...list].sort((a, b) =>
      String(b.kickoff ?? "").localeCompare(String(a.kickoff ?? "")),
    );
    const form = sorted.slice(0, length).map((m) => {
      const isHome = m.homeTeam === team;
      const own = isHome ? m.homeScore : m.awayScore;
      const other = isHome ? m.awayScore : m.homeScore;
      if (own === other) return "T" as AmericanFootballResult;
      return (own > other ? "W" : "L") as AmericanFootballResult;
    });
    index[team] = form;
  }
  return index;
}

export function buildAmericanFootballStandings(
  raw: unknown,
  options: { leagueType?: string; season?: number; via?: string } = {},
): AmericanFootballStandingsResponse {
  // Standings arrive as one entry per conference, each carrying its own team
  // rows. Group by conference/division rather than flattening, because an NFL
  // table is read division-first.
  const groups: AmericanFootballStandingsGroup[] = [];

  for (const row of afRows(raw)) {
    if (!row || typeof row !== "object") continue;
    const block = row as {
      leagueName?: unknown;
      abbreviation?: unknown;
      division?: unknown;
      year?: unknown;
      data?: unknown;
    };

    const label = afStr(block.leagueName) || afStr(block.abbreviation) || "Standings";
    const division = afStr(block.division);
    const groupName = division && !label.includes(division) ? `${label} · ${division}` : label;

    const rows: AmericanFootballStandingsRow[] = [];
    for (const item of afRows(block.data)) {
      if (!item || typeof item !== "object") continue;
      const entry = item as {
        team?: { id?: unknown; name?: unknown; displayName?: unknown; logo?: unknown; abbreviation?: unknown };
        statistics?: { name?: unknown; value?: unknown }[];
        division?: unknown;
        conference?: unknown;
      };
      const statistics = Array.isArray(entry.statistics) ? entry.statistics : [];
      // Statistics come as name/value pairs, so read by name rather than index.
      const stat = (name: string): number | undefined => {
        const hit = statistics.find(
          (s) => String(s?.name ?? "").trim().toLowerCase() === name.toLowerCase(),
        );
        if (!hit) return undefined;
        const n = afNum(hit.value, Number.NaN);
        return Number.isFinite(n) ? n : undefined;
      };

      const teamName = afStr(entry.team?.displayName) ||
        afStr(entry.team?.name) ||
        afStr(entry.team?.abbreviation);
      if (!teamName) continue;

      const wins = stat("wins") ?? 0;
      const losses = stat("losses") ?? 0;
      const ties = stat("ties") ?? stat("ties_total") ?? 0;
      const pointsFor = stat("pointsFor") ?? stat("points_for") ?? stat("pointsfor");
      const pointsAgainst = stat("pointsAgainst") ?? stat("points_against") ?? stat("pointsagainst");

      rows.push({
        rank: rows.length + 1,
        team: {
          id: entry.team?.id != null ? String(entry.team.id) : undefined,
          name: teamName,
          abbreviation: afStr(entry.team?.abbreviation),
          logo: afStr(entry.team?.logo),
        },
        wins,
        losses,
        ties,
        played: wins + losses + ties,
        winPercentage: americanFootballWinPercentage(wins, losses, ties),
        pointsFor,
        pointsAgainst,
        pointDifferential:
          pointsFor != null && pointsAgainst != null
            ? Math.round((pointsFor - pointsAgainst) * 10) / 10
            : undefined,
        streak: afStr(statistics.find((s) => /streak/i.test(String(s?.name ?? "")))?.value as unknown),
        division: afStr(entry.division) ?? division,
        conference: afStr(entry.conference) ?? afStr(block.leagueName),
      });
    }

    if (rows.length === 0) continue;
    // Rank inside the group by win percentage, then point differential.
    rows.sort((a, b) => {
      if (b.winPercentage !== a.winPercentage) return b.winPercentage - a.winPercentage;
      return (b.pointDifferential ?? 0) - (a.pointDifferential ?? 0);
    });
    rows.forEach((r, i) => {
      r.rank = i + 1;
    });

    groups.push({ name: groupName, rows });
  }

  const firstYear = afRows(raw)
    .map((r) => afNum((r as { year?: unknown })?.year, Number.NaN))
    .find((n) => Number.isFinite(n));

  return {
    leagueType: options.leagueType || "NFL",
    season: options.season ?? (firstYear || undefined),
    groups,
    updatedAt: new Date().toISOString(),
    via: options.via,
  };
}
