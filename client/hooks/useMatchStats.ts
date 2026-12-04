import { useEffect, useState } from 'react';
import type { BoxScoreResponse, MatchStatisticsResponse } from '@shared/sports-core';
import { fetchBoxScore, fetchMatchStatistics, snapshotInfo, type DataSource, type SnapshotInfo } from '@/lib/sports-api';

interface Options {
  /** Provider refreshes stats every 5 minutes; poll a little faster than that. */
  refreshInterval?: number;
  enabled?: boolean;
}

export function useMatchStatistics(matchId: string | undefined, options: Options = {}) {
  const { refreshInterval = 60_000, enabled = true } = options;
  const [stats, setStats] = useState<MatchStatisticsResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [source, setSource] = useState<DataSource | null>(null);
  const [snapshot, setSnapshot] = useState<SnapshotInfo | null>(null);

  const load = async (initial = false) => {
    if (!matchId) return;
    try {
      if (initial) setLoading(true);
      const payload = await fetchMatchStatistics(matchId);
      setStats(payload);
      setSource(payload.source_);
      setSnapshot(snapshotInfo(payload) ?? null);
      setError(null);
    } catch (err) {
      // Stats are missing for some competitions; keep the message for the UI
      // but do not treat it as a fatal error.
      setError(err instanceof Error ? err.message : 'Statistics unavailable');
    } finally {
      if (initial) setLoading(false);
    }
  };

  useEffect(() => {
    if (!matchId || !enabled) return;
    load(true);
    if (!refreshInterval) return;
    const timer = setInterval(() => load(false), refreshInterval);
    return () => clearInterval(timer);
  }, [matchId, enabled, refreshInterval]);

  return { stats, loading, error, source, snapshot, refetch: () => load(false) };
}

export function useBoxScore(matchId: string | undefined, options: Options = {}) {
  const { refreshInterval = 60_000, enabled = true } = options;
  const [boxScore, setBoxScore] = useState<BoxScoreResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [source, setSource] = useState<DataSource | null>(null);
  const [snapshot, setSnapshot] = useState<SnapshotInfo | null>(null);

  const load = async (initial = false) => {
    if (!matchId) return;
    try {
      if (initial) setLoading(true);
      const payload = await fetchBoxScore(matchId);
      setBoxScore(payload);
      setSource(payload.source_);
      setSnapshot(snapshotInfo(payload) ?? null);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Box score unavailable');
    } finally {
      if (initial) setLoading(false);
    }
  };

  useEffect(() => {
    if (!matchId || !enabled) return;
    load(true);
    if (!refreshInterval) return;
    const timer = setInterval(() => load(false), refreshInterval);
    return () => clearInterval(timer);
  }, [matchId, enabled, refreshInterval]);

  return { boxScore, loading, error, source, snapshot, refetch: () => load(false) };
}
