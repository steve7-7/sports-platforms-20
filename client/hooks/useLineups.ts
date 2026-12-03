import { useEffect, useState } from 'react';
import type { LineupsResponse } from '@shared/sports-core';
import { fetchLineups, type DataSource } from '@/lib/sports-api';

export interface UseLineupsOptions {
  /**
   * Re-check interval. Lineups are published from ~40 minutes before kick-off
   * and confirmed XIs rarely change, so this is deliberately slow; it mainly
   * picks up late replacements.
   */
  refreshInterval?: number;
  /** Skip fetching until the panel is visible. */
  enabled?: boolean;
}

export function useLineups(matchId: string | undefined, options: UseLineupsOptions = {}) {
  const { refreshInterval = 5 * 60 * 1000, enabled = true } = options;

  const [lineups, setLineups] = useState<LineupsResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [source, setSource] = useState<DataSource | null>(null);

  const load = async (initial = false) => {
    if (!matchId) return;
    try {
      if (initial) setLoading(true);
      const payload = await fetchLineups(matchId);
      setLineups(payload);
      setSource(payload.source_);
      setError(null);
    } catch (err) {
      // Missing lineups are normal before kick-off, so keep it quiet.
      setError(err instanceof Error ? err.message : 'Lineups unavailable');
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

  return {
    lineups,
    loading,
    error,
    source,
    /** True when both teams have a confirmed starting XI. */
    confirmed: Boolean(lineups?.confirmed),
    refetch: () => load(false),
  };
}
