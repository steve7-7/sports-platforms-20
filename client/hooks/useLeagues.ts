import { useEffect, useState } from 'react';
import type { LeagueSummary } from '@shared/sports-core';
import { fetchLeagues } from '@/lib/sports-api';

export type League = LeagueSummary;

export function useLeagues(refreshInterval = 300000) {
  const [leagues, setLeagues] = useState<League[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchData = async (isInitial = false) => {
    try {
      if (isInitial) setLoading(true);
      const data = await fetchLeagues({ limit: 50 });
      setLeagues(data.leagues);
      setError(null);
    } catch (err) {
      console.error('Error fetching leagues:', err);
      setError(err instanceof Error ? err.message : 'Unknown error');
    } finally {
      if (isInitial) setLoading(false);
    }
  };

  useEffect(() => {
    fetchData(true);
    const interval = setInterval(() => fetchData(false), refreshInterval);
    return () => clearInterval(interval);
  }, [refreshInterval]);

  return { leagues, loading, error, refetch: fetchData };
}
