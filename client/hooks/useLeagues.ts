import { useEffect, useState } from 'react';
import type { LeagueSummary, LeaguesResponse } from '@shared/api';

export type League = LeagueSummary;

export function useLeagues(refreshInterval = 300000) {
  const [leagues, setLeagues] = useState<League[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchLeagues = async (isInitial = false) => {
    try {
      if (isInitial) setLoading(true);
      const res = await fetch('/api/leagues?limit=50');
      const data = await res.json().catch(() => null);

      if (!res.ok) {
        throw new Error(data?.error || `Failed to fetch leagues (${res.status})`);
      }

      const payload = data as LeaguesResponse | League[];
      setLeagues(Array.isArray(payload) ? payload : payload.leagues || []);
      setError(null);
    } catch (err) {
      console.error('Error fetching leagues:', err);
      setError(err instanceof Error ? err.message : 'Unknown error');
    } finally {
      if (isInitial) setLoading(false);
    }
  };

  useEffect(() => {
    fetchLeagues(true);
    const interval = setInterval(() => fetchLeagues(false), refreshInterval);
    return () => clearInterval(interval);
  }, [refreshInterval]);

  return { leagues, loading, error, refetch: fetchLeagues };
}
