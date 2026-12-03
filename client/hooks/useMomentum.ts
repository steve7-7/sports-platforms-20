import { useEffect, useState } from 'react';
import type { MomentumResponse } from '@shared/sports-core';
import { fetchMomentum, type DataSource } from '@/lib/sports-api';

interface Options {
  /** Momentum is recomputed server-side; poll at a live-match cadence. */
  refreshInterval?: number;
  enabled?: boolean;
}

export function useMomentum(matchId: string | undefined, options: Options = {}) {
  const { refreshInterval = 60_000, enabled = true } = options;
  const [momentum, setMomentum] = useState<MomentumResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [source, setSource] = useState<DataSource | null>(null);

  const load = async (initial = false) => {
    if (!matchId) return;
    try {
      if (initial) setLoading(true);
      const payload = await fetchMomentum(matchId);
      setMomentum(payload);
      setSource(payload.source_);
      setError(null);
    } catch (err) {
      // Momentum is optional: a missing reading must not break the page.
      setError(err instanceof Error ? err.message : 'Momentum unavailable');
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

  return { momentum, loading, error, source, refetch: () => load(false) };
}
