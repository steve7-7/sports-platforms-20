import { useEffect, useState } from 'react';

export interface League {
  id: string;
  name: string;
  country?: string | { code?: string; name?: string; logo?: string };
  countryCode?: string;
  logo?: string;
  type?: string;
  season?: number;
  teamsCount?: number;
  matchesCount?: number;
}

export function useLeagues(refreshInterval = 60000) {
  const [leagues, setLeagues] = useState<League[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchLeagues = async () => {
    try {
      setLoading(true);
      const res = await fetch('/api/leagues?limit=50');
      if (!res.ok) throw new Error('Failed to fetch leagues');
      const data = await res.json();

      const leaguesArray = Array.isArray(data) ? data : data.leagues || [];
      setLeagues(leaguesArray);
      setError(null);
    } catch (err) {
      console.error('Error fetching leagues:', err);
      setError(err instanceof Error ? err.message : 'Unknown error');
      setLeagues([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLeagues();

    const interval = setInterval(() => {
      fetchLeagues();
    }, refreshInterval);

    return () => clearInterval(interval);
  }, [refreshInterval]);

  return { leagues, loading, error, refetch: fetchLeagues };
}
