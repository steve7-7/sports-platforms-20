import { useCallback, useEffect, useState } from 'react';
import type {
  AmericanFootballMatch,
  AmericanFootballStandingsGroup,
} from '@shared/sports-core';
import {
  demoteStaleAmericanFootball,
  snapshotIsStale,
  watchLocalDay,
} from '@/lib/live-freshness';
import {
  SportsApiError,
  fetchAmericanFootballMatches,
  fetchAmericanFootballStandings,
  snapshotInfo,
  type AmericanFootballMatchesResult,
  type DataSource,
  type SnapshotInfo,
} from '@/lib/sports-api';

const POLL_MS = 30_000;

/** Structured reason for a failure, so the page can pick the right message. */
function describe(err: unknown, fallback: string): { message: string; rateLimited: boolean } {
  if (err instanceof SportsApiError) {
    return {
      message: err.message,
      rateLimited: err.code === 'UPSTREAM_RATE_LIMITED' || /rate limit|quota/i.test(err.message),
    };
  }
  const message = err instanceof Error ? err.message : fallback;
  return { message, rateLimited: /rate limit|429|daily request limits|quota/i.test(message) };
}

export interface AmericanFootballMatchesState {
  matches: AmericanFootballMatch[];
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
 * NFL scoreboard for one date, polled only while the day is "today" — a past
 * or future date is static, so polling it would just burn quota.
 *
 * An empty day is a normal result (no games scheduled), not an error.
 */
export function useAmericanFootballMatches(
  options: { date?: string; leagueType?: string; season?: string } = {},
): AmericanFootballMatchesState {
  const { date, leagueType, season } = options;
  const [matches, setMatches] = useState<AmericanFootballMatch[]>([]);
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
        const payload: AmericanFootballMatchesResult = await fetchAmericanFootballMatches({
          date,
          leagueType,
          season,
        });
        if (cancelled) return;
        // See useBasketball: never replay a captured live clock as current.
        const fresh = demoteStaleAmericanFootball(payload.matches, snapshotIsStale(snapshotInfo(payload)));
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
        const { message, rateLimited: limited } = describe(err, 'NFL scores are unavailable');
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
  }, [date, leagueType, season, tick]);

  return {
    matches,
    liveCount,
    timezone,
    loading,
    error,
    source,
    snapshot,
    rateLimited,
    updatedAt,
    refetch,
  };
}

export interface AmericanFootballStandingsState {
  groups: AmericanFootballStandingsGroup[];
  season: number | null;
  loading: boolean;
  error: string | null;
  source: DataSource | null;
  snapshot: SnapshotInfo | null;
  rateLimited: boolean;
}

/**
 * Conference/division tables. Standings move once a game night, so there is
 * no poll — a long cache lifetime is correct here.
 */
export function useAmericanFootballStandings(
  leagueType: string | null,
  season?: string | number | null,
): AmericanFootballStandingsState {
  const [groups, setGroups] = useState<AmericanFootballStandingsGroup[]>([]);
  const [resolvedSeason, setResolvedSeason] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [source, setSource] = useState<DataSource | null>(null);
  const [snapshot, setSnapshot] = useState<SnapshotInfo | null>(null);
  const [rateLimited, setRateLimited] = useState(false);

  useEffect(() => {
    if (!leagueType) {
      setGroups([]);
      setError(null);
      return;
    }

    let cancelled = false;
    setLoading(true);

    fetchAmericanFootballStandings({ leagueType, season: season ?? undefined })
      .then((payload) => {
        if (cancelled) return;
        setGroups(payload.groups);
        setResolvedSeason(payload.season ?? (season != null ? Number(season) : null));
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
  }, [leagueType, season]);

  return { groups, season: resolvedSeason, loading, error, source, snapshot, rateLimited };
}
