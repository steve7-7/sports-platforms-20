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
}

export interface StandingsGroup {
  name: string;
  rows: StandingsRow[];
}

export interface StandingsResponse {
  league: { id: string; name: string; logo?: string; season?: number };
  groups: StandingsGroup[];
  updatedAt: string;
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
