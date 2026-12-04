import { useEffect, useState } from 'react';
import type { LiveMatch } from '@shared/sports-core';
import { fetchLiveMatches, snapshotInfo, type DataSource, type SnapshotInfo } from '@/lib/sports-api';
import { demoteStaleFootball, snapshotIsStale } from '@/lib/live-freshness';

export type Match = LiveMatch;

export interface UseLiveMatchesOptions {
  /** Poll interval in ms (default 30s — the provider refreshes once a minute). */
  refreshInterval?: number;
  /** Optional IANA timezone, defaults to the provider default (UTC). */
  timezone?: string;
  /** Set false to omit fixtures that have not kicked off yet. */
  includeUpcoming?: boolean;
}

export function useLiveMatches(options: UseLiveMatchesOptions | number = {}) {
  const opts: UseLiveMatchesOptions =
    typeof options === 'number' ? { refreshInterval: options } : options;
  const { refreshInterval = 30000, timezone = 'UTC', includeUpcoming = true } = opts;

  const [matches, setMatches] = useState<Match[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [liveCount, setLiveCount] = useState(0);
  const [source, setSource] = useState<DataSource | null>(null);
  const [snapshot, setSnapshot] = useState<SnapshotInfo | null>(null);
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);

  const fetchMatches = async (isInitial = false) => {
    try {
      if (isInitial) setLoading(true);
      const payload = await fetchLiveMatches({ timezone, includeUpcoming });
      // A snapshot captured mid-match must not keep drawing a live clock.
      const fresh = demoteStaleFootball(payload.matches, snapshotIsStale(snapshotInfo(payload)));
      setMatches(fresh);
      setLiveCount(fresh.filter((m) => m.status === 'live').length);
      setSource(payload.source_);
      setSnapshot(snapshotInfo(payload) ?? null);
      setUpdatedAt(payload.updatedAt);
      setError(null);
    } catch (err) {
      console.error('Error fetching live matches:', err);
      setError(err instanceof Error ? err.message : 'Unknown error');
    } finally {
      if (isInitial) setLoading(false);
    }
  };

  useEffect(() => {
    fetchMatches(true);
    const interval = setInterval(() => fetchMatches(false), refreshInterval);
    return () => clearInterval(interval);
  }, [refreshInterval, timezone, includeUpcoming]);

  return { matches, loading, error, liveCount, source, snapshot, updatedAt, refetch: fetchMatches };
}
