import { useEffect, useState } from 'react';

export interface Match {
  id: string;
  homeTeam: string;
  awayTeam: string;
  homeScore: number;
  awayScore: number;
  minute: number;
  status: 'live' | 'finished' | 'upcoming';
  possessionHome?: number;
  possessionAway?: number;
  shotsHome?: number;
  shotsAway?: number;
  homeTeamLogo?: string;
  awayTeamLogo?: string;
  homeTeamFlag?: string;
  awayTeamFlag?: string;
  league?: string;
  date?: string;
  time?: string;
}

export function useLiveMatches(refreshInterval = 30000) {
  const [matches, setMatches] = useState<Match[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchMatches = async (isInitial = false) => {
    try {
      if (isInitial) setLoading(true);
      const res = await fetch('/api/live-matches');
      if (!res.ok) throw new Error('Failed to fetch matches');
      const data = await res.json();

      // Handle both array response and object response
      const matchesArray = Array.isArray(data) ? data : data.matches || [];
      setMatches(matchesArray);
      setError(null);
    } catch (err) {
      console.error('Error fetching live matches:', err);
      setError(err instanceof Error ? err.message : 'Unknown error');
      // Return empty array on error instead of keeping stale data
      setMatches([]);
    } finally {
      if (isInitial) setLoading(false);
    }
  };

  useEffect(() => {
    fetchMatches(true);

    const interval = setInterval(() => {
      fetchMatches(false);
    }, refreshInterval);

    return () => clearInterval(interval);
  }, [refreshInterval]);

  return { matches, loading, error, refetch: fetchMatches };
}
