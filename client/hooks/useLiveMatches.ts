import { useEffect, useState } from 'react';
import type { LiveMatch, LiveMatchesResponse } from '@shared/api';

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
  const { refreshInterval = 30000, timezone, includeUpcoming = true } = opts;

  const [matches, setMatches] = useState<Match[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [liveCount, setLiveCount] = useState(0);

  const fetchMatches = async (isInitial = false) => {
    try {
      if (isInitial) setLoading(true);
      const params = new URLSearchParams();
      if (timezone) params.set('timezone', timezone);
      if (!includeUpcoming) params.set('includeUpcoming', 'false');
      const qs = params.toString();

      const res = await fetch(`/api/live-matches${qs ? `?${qs}` : ''}`);
      const data = await res.json().catch(() => null);

      if (!res.ok) {
        throw new Error(data?.error || `Failed to fetch matches (${res.status})`);
      }

      const payload = data as LiveMatchesResponse | Match[];
      const list = Array.isArray(payload) ? payload : payload.matches || [];
      setMatches(list);
      setLiveCount(Array.isArray(payload) ? list.length : payload.liveCount ?? 0);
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

  return { matches, loading, error, liveCount, refetch: fetchMatches };
}
