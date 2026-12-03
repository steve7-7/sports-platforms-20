/**
 * Shared code between client and server
 * Useful to share types between client and server
 * and/or small pure JS functions that can be used on both client and server
 */

/**
 * Example response type for /api/demo
 */
export interface DemoResponse {
  message: string;
}

/** Normalised match status used by the UI. */
export type MatchStatus =
  | 'live'
  | 'halftime'
  | 'finished'
  | 'upcoming'
  | 'postponed'
  | 'cancelled'
  | 'unknown';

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
  source: 'highlightly';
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
  matchesToday: number | null;
  liveMatches: number | null;
  liveStates: Record<string, number>;
  error?: string;
  hint?: string;
}
