import { useCallback, useEffect, useState } from 'react';
import type { NewsArticle } from '@shared/espn-news';
import { DEFAULT_ESPN_FEED } from '@shared/espn-news';
import { fetchNews, snapshotInfo, type DataSource, type SnapshotInfo } from '@/lib/sports-api';

/**
 * News refreshes far less often than scores: editors publish a few stories an
 * hour, so polling every minute would only add load. Five minutes keeps the
 * section current without hammering ESPN.
 */
const POLL_MS = 5 * 60_000;

export interface NewsState {
  articles: NewsArticle[];
  header?: string;
  loading: boolean;
  /** True only on the first load; later polls keep the previous list visible. */
  refreshing: boolean;
  error: string | null;
  source: DataSource | null;
  snapshot: SnapshotInfo | null;
  updatedAt: string | null;
  refetch: () => void;
}

export function useNews(feedId: string = DEFAULT_ESPN_FEED.id, limit = 24): NewsState {
  const [articles, setArticles] = useState<NewsArticle[]>([]);
  const [header, setHeader] = useState<string | undefined>();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [source, setSource] = useState<DataSource | null>(null);
  const [snapshot, setSnapshot] = useState<SnapshotInfo | null>(null);
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);
  const [tick, setTick] = useState(0);

  const refetch = useCallback(() => setTick((n) => n + 1), []);

  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setInterval> | undefined;

    const load = async (initial: boolean) => {
      if (initial) {
        setLoading(true);
        // Switching feed should not show the previous league's stories while
        // the new ones arrive.
        setArticles([]);
      } else {
        setRefreshing(true);
      }

      try {
        const payload = await fetchNews(feedId, { limit });
        if (cancelled) return;
        setArticles(payload.articles);
        setHeader(payload.header);
        setUpdatedAt(payload.updatedAt);
        setSource(payload.source_);
        setSnapshot(snapshotInfo(payload) ?? null);
        setError(null);
      } catch (err) {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : 'Sports news is unavailable');
      } finally {
        if (!cancelled) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    };

    load(true);
    timer = setInterval(() => load(false), POLL_MS);

    return () => {
      cancelled = true;
      if (timer) clearInterval(timer);
    };
  }, [feedId, limit, tick]);

  return { articles, header, loading, refreshing, error, source, snapshot, updatedAt, refetch };
}
