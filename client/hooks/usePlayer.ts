import { useEffect, useState } from 'react';
import type { PlayerResponse, PlayerSearchResponse } from '@shared/sports-core';
import { fetchPlayer, searchPlayers, snapshotInfo, type DataSource, type SnapshotInfo } from '@/lib/sports-api';

/**
 * Player profile. Player detail refreshes once a day upstream, so there is no
 * poll: the page loads once and offers an explicit refresh.
 */
export function usePlayer(playerId: string | undefined) {
  const [player, setPlayer] = useState<PlayerResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [source, setSource] = useState<DataSource | null>(null);
  const [snapshot, setSnapshot] = useState<SnapshotInfo | null>(null);

  const load = async (initial = false) => {
    if (!playerId) return;
    try {
      if (initial) setLoading(true);
      const payload = await fetchPlayer(playerId);
      setPlayer(payload);
      setSource(payload.source_);
      setSnapshot(snapshotInfo(payload) ?? null);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Player unavailable');
    } finally {
      if (initial) setLoading(false);
    }
  };

  useEffect(() => {
    if (!playerId) return;
    setPlayer(null);
    setError(null);
    load(true);
  }, [playerId]);

  return { player, loading, error, source, snapshot, refetch: () => load(false) };
}

/**
 * Player search. Debounced by the caller; `query` changes trigger a request
 * only once it is long enough to be meaningful.
 */
export function usePlayerSearch(query: string, { minLength = 2 } = {}) {
  const [results, setResults] = useState<PlayerSearchResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < minLength) {
      setResults(null);
      setError(null);
      setLoading(false);
      return;
    }

    let cancelled = false;
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const payload = await searchPlayers(trimmed);
        if (cancelled) return;
        setResults(payload);
        setError(null);
      } catch (err) {
        if (cancelled) return;
        setResults(null);
        setError(err instanceof Error ? err.message : 'Search failed');
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 350);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query, minLength]);

  return { results, loading, error };
}
