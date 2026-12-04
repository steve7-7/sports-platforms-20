import { useCallback, useEffect, useState } from 'react';
import type {
  BasketballCountry,
  BasketballFormResponse,
  BasketballHeadToHeadResponse,
  BasketballLeague,
  BasketballMatch,
  BasketballMatchDetailResponse,
  BasketballStandingsGroup,
  BasketballTeamResponse,
} from '@shared/sports-core';
import {
  demoteStaleBasketball,
  snapshotIsStale,
  watchLocalDay,
} from '@/lib/live-freshness';
import {
  SportsApiError,
  fetchBasketballCountries,
  fetchBasketballForm,
  fetchBasketballHeadToHead,
  fetchBasketballLeagues,
  fetchBasketballMatchDetail,
  fetchBasketballMatches,
  fetchBasketballStandings,
  fetchBasketballTeam,
  snapshotInfo,
  type DataSource,
  type SnapshotInfo,
} from '@/lib/sports-api';

const POLL_MS = 30_000;

/** Structured reason for a failure, so pages can pick the right message. */
function describe(err: unknown, fallback: string): { message: string; rateLimited: boolean } {
  if (err instanceof SportsApiError) {
    return { message: err.message, rateLimited: err.code === 'UPSTREAM_RATE_LIMITED' || /rate limit|quota/i.test(err.message) };
  }
  const message = err instanceof Error ? err.message : fallback;
  return { message, rateLimited: /rate limit|429|daily request limits|quota/i.test(message) };
}

export interface BasketballMatchesState {
  matches: BasketballMatch[];
  liveCount: number;
  timezone: string | null;
  loading: boolean;
  error: string | null;
  source: DataSource | null;
  snapshot: SnapshotInfo | null;
  rateLimited: boolean;
  updatedAt: string | null;
  refetch: () => void;
}

/**
 * Scoreboard for one date, polled only while the day is "today" — a past or
 * future date is static, so polling it would just burn quota.
 *
 * Basketball days can be genuinely empty (off-season, rest days), so an empty
 * list is a normal result, not an error.
 */
export function useBasketballMatches(
  options: { date?: string; leagueId?: string; leagueName?: string; season?: string } = {},
): BasketballMatchesState {
  const { date, leagueId, leagueName, season } = options;
  const [matches, setMatches] = useState<BasketballMatch[]>([]);
  const [liveCount, setLiveCount] = useState(0);
  const [timezone, setTimezone] = useState<string | null>(null);
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [source, setSource] = useState<DataSource | null>(null);
  const [snapshot, setSnapshot] = useState<SnapshotInfo | null>(null);
  const [rateLimited, setRateLimited] = useState(false);
  const [tick, setTick] = useState(0);

  const refetch = useCallback(() => setTick((n) => n + 1), []);

  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setInterval> | undefined;

    const load = async (initial: boolean) => {
      if (initial) setLoading(true);
      try {
        const payload = await fetchBasketballMatches({ date, leagueId, leagueName, season });
        if (cancelled) return;
        // A snapshot replayed hours later still carries whatever was "live" at
        // capture time, so drop the live clock rather than drawing a frozen game.
        const fresh = demoteStaleBasketball(payload.matches, snapshotIsStale(snapshotInfo(payload)));
        setMatches(fresh);
        setLiveCount(fresh.filter((m) => m.status === 'live').length);
        setTimezone(payload.timezone ?? null);
        setUpdatedAt(payload.updatedAt ?? null);
        setSource(payload.source_);
        setSnapshot(snapshotInfo(payload) ?? null);
        setRateLimited(false);
        setError(null);
      } catch (err) {
        if (cancelled) return;
        const { message, rateLimited: limited } = describe(err, 'Basketball scores are unavailable');
        setRateLimited(limited);
        setError(message);
      } finally {
        if (initial && !cancelled) setLoading(false);
      }
    };

    setMatches([]);
    setError(null);
    load(true);

    const today = new Date().toLocaleDateString('en-CA');
    if (!date || date === today) {
      timer = setInterval(() => load(false), POLL_MS);
    }

    return () => {
      cancelled = true;
      if (timer) clearInterval(timer);
    };
  }, [date, leagueId, leagueName, season, tick]);

  return { matches, liveCount, timezone, loading, error, source, snapshot, rateLimited, updatedAt, refetch };
}

export interface BasketballLeaguesState {
  leagues: BasketballLeague[];
  total: number;
  loading: boolean;
  error: string | null;
  source: DataSource | null;
  snapshot: SnapshotInfo | null;
  refetch: () => void;
}

/** League catalogue. Changes a few times a season, so no polling. */
export function useBasketballLeagues(
  options: { country?: string; search?: string; limit?: number } = {},
): BasketballLeaguesState {
  const { country, search, limit = 100 } = options;
  const [leagues, setLeagues] = useState<BasketballLeague[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [source, setSource] = useState<DataSource | null>(null);
  const [snapshot, setSnapshot] = useState<SnapshotInfo | null>(null);
  const [tick, setTick] = useState(0);

  const refetch = useCallback(() => setTick((n) => n + 1), []);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);

    fetchBasketballLeagues({ country, search, limit })
      .then((payload) => {
        if (cancelled) return;
        setLeagues(payload.leagues);
        setTotal(payload.total);
        setSource(payload.source_);
        setSnapshot(snapshotInfo(payload) ?? null);
        setError(null);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setError(describe(err, 'Basketball leagues are unavailable').message);
        setLeagues([]);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [country, search, limit, tick]);

  return { leagues, total, loading, error, source, snapshot, refetch };
}

export interface BasketballCountriesState {
  countries: BasketballCountry[];
  loading: boolean;
  error: string | null;
  source: DataSource | null;
  snapshot: SnapshotInfo | null;
}

export function useBasketballCountries(): BasketballCountriesState {
  const [countries, setCountries] = useState<BasketballCountry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [source, setSource] = useState<DataSource | null>(null);
  const [snapshot, setSnapshot] = useState<SnapshotInfo | null>(null);

  useEffect(() => {
    let cancelled = false;

    fetchBasketballCountries()
      .then((payload) => {
        if (cancelled) return;
        setCountries(payload.countries);
        setSource(payload.source_);
        setSnapshot(snapshotInfo(payload) ?? null);
        setError(null);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setError(describe(err, 'Countries are unavailable').message);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  return { countries, loading, error, source, snapshot };
}

export interface BasketballStandingsState {
  groups: BasketballStandingsGroup[];
  leagueName: string | null;
  season: number | null;
  loading: boolean;
  error: string | null;
  source: DataSource | null;
  snapshot: SnapshotInfo | null;
  rateLimited: boolean;
}

/**
 * Standings for a league+season. Standings move once a game night, so a long
 * cache lifetime is fine and there is no poll.
 */
export function useBasketballStandings(
  leagueId: string | null,
  season: number | string | null,
): BasketballStandingsState {
  const [groups, setGroups] = useState<BasketballStandingsGroup[]>([]);
  const [leagueName, setLeagueName] = useState<string | null>(null);
  const [resolvedSeason, setResolvedSeason] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [source, setSource] = useState<DataSource | null>(null);
  const [snapshot, setSnapshot] = useState<SnapshotInfo | null>(null);
  const [rateLimited, setRateLimited] = useState(false);

  useEffect(() => {
    if (!leagueId || !season) {
      setGroups([]);
      setError(null);
      return;
    }

    let cancelled = false;
    setLoading(true);

    fetchBasketballStandings(leagueId, season)
      .then((payload) => {
        if (cancelled) return;
        setGroups(payload.groups);
        setLeagueName(payload.league?.name ?? null);
        setResolvedSeason(payload.league?.season ?? (Number(season) || null));
        setSource(payload.source_);
        setSnapshot(snapshotInfo(payload) ?? null);
        setRateLimited(false);
        setError(null);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        const { message, rateLimited: limited } = describe(err, 'Standings are unavailable');
        setRateLimited(limited);
        setError(message);
        setGroups([]);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [leagueId, season]);

  return { groups, leagueName, season: resolvedSeason, loading, error, source, snapshot, rateLimited };
}

export interface BasketballMatchDetailState {
  detail: BasketballMatchDetailResponse | null;
  loading: boolean;
  error: string | null;
  source: DataSource | null;
  snapshot: SnapshotInfo | null;
  rateLimited: boolean;
}

/**
 * One game. Live games refresh every 30 s because the clock and score move;
 * a finished game is loaded once.
 */
export function useBasketballMatchDetail(matchId: string | undefined): BasketballMatchDetailState {
  const [detail, setDetail] = useState<BasketballMatchDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [source, setSource] = useState<DataSource | null>(null);
  const [snapshot, setSnapshot] = useState<SnapshotInfo | null>(null);
  const [rateLimited, setRateLimited] = useState(false);

  useEffect(() => {
    if (!matchId) {
      setLoading(false);
      return;
    }

    let cancelled = false;
    let timer: ReturnType<typeof setInterval> | undefined;

    const load = async (initial: boolean) => {
      if (initial) setLoading(true);
      try {
        const payload = await fetchBasketballMatchDetail(matchId);
        if (cancelled) return;
        setDetail(payload);
        setSource(payload.source_);
        setSnapshot(snapshotInfo(payload) ?? null);
        setRateLimited(false);
        setError(null);

        // Only a live game is worth polling; anything else is frozen.
        if (payload.match.status === 'live' && !timer) {
          timer = setInterval(() => load(false), 30_000);
        } else if (payload.match.status !== 'live' && timer) {
          clearInterval(timer);
          timer = undefined;
        }
      } catch (err) {
        if (cancelled) return;
        const { message, rateLimited: limited } = describe(err, 'Match detail is unavailable');
        setRateLimited(limited);
        setError(message);
        if (initial) setDetail(null);
      } finally {
        if (initial && !cancelled) setLoading(false);
      }
    };

    setDetail(null);
    setError(null);
    load(true);

    return () => {
      cancelled = true;
      if (timer) clearInterval(timer);
    };
  }, [matchId]);

  return { detail, loading, error, source, snapshot, rateLimited };
}

export interface BasketballFormState {
  form: BasketballFormResponse | null;
  loading: boolean;
  error: string | null;
  available: boolean;
}

/** Recent form for a team. Absence is normal for a new side, so it is flagged, not thrown. */
export function useBasketballForm(teamId: string | undefined): BasketballFormState {
  const [form, setForm] = useState<BasketballFormResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!teamId) {
      setForm(null);
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);

    fetchBasketballForm(teamId)
      .then((payload) => {
        if (cancelled) return;
        setForm(payload);
        setError(null);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setError(describe(err, 'Form is unavailable').message);
        setForm(null);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [teamId]);

  return { form, loading, error, available: Boolean(teamId) && (!form || form.games.length > 0) };
}

export interface BasketballHeadToHeadState {
  head: BasketballHeadToHeadResponse | null;
  loading: boolean;
  error: string | null;
}

export function useBasketballHeadToHead(
  teamOne: string | undefined,
  teamTwo: string | undefined,
): BasketballHeadToHeadState {
  const [head, setHead] = useState<BasketballHeadToHeadResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!teamOne || !teamTwo || teamOne === teamTwo) {
      setHead(null);
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);

    fetchBasketballHeadToHead(teamOne, teamTwo)
      .then((payload) => {
        if (cancelled) return;
        setHead(payload);
        setError(null);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setError(describe(err, 'Head to head is unavailable').message);
        setHead(null);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [teamOne, teamTwo]);

  return { head, loading, error };
}

export interface BasketballTeamStatsState {
  team: BasketballTeamResponse | null;
  loading: boolean;
  error: string | null;
}

export function useBasketballTeamStats(teamId: string | undefined): BasketballTeamStatsState {
  const [team, setTeam] = useState<BasketballTeamResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!teamId) {
      setTeam(null);
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);

    fetchBasketballTeam(teamId)
      .then((payload) => {
        if (cancelled) return;
        setTeam(payload);
        setError(null);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setError(describe(err, 'Team statistics are unavailable').message);
        setTeam(null);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [teamId]);

  return { team, loading, error };
}
