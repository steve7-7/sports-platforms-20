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

// Domain types and pure helpers live in shared/sports-core.ts so the same code
// runs on Node (Express), Vercel/Netlify functions and the Supabase relay.
export type {
  LiveMatch,
  LiveMatchesResponse,
  MatchStatus,
  SportsApiError,
  LeagueSummary,
  LeaguesResponse,
  StandingsRow,
  StandingsGroup,
  StandingsResponse,
  SportsApiHealth,
} from "./sports-core";
