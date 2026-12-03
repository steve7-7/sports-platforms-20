/**
 * Node-side entry point for the shared sports core. The implementation lives
 * in shared/sports-core.ts so the Supabase relay (Deno) and the app share the
 * exact same mapping logic. Re-exported here for existing imports/tests.
 */
export {
  SPORTS_API_BASE_URL,
  LIVE_STATUSES,
  parseScore,
  mapStatus,
  mapMatch,
  todayInTimezone,
  formatDate,
  formatTime,
  safeTimezone,
  buildLiveMatchesResponse,
} from "../../shared/sports-core";

export type { HighlightlyMatch, HighlightlyMatchesPayload } from "../../shared/sports-core";
