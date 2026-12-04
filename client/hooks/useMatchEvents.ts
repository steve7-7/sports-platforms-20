import { useEffect, useMemo, useRef, useState } from 'react';
import type { MatchDetailResponse, MatchEvent } from '@shared/sports-core';
import { fetchMatchDetail, snapshotInfo, type DataSource, type SnapshotInfo } from '@/lib/sports-api';

export interface UseMatchEventsOptions {
  /** Poll interval in ms. The provider refreshes events once a minute. */
  refreshInterval?: number;
  /** IANA timezone for kick-off formatting. */
  timezone?: string;
  /** Date of the fixture (YYYY-MM-DD); defaults to today. */
  date?: string;
}

export function useMatchEvents(matchId: string | undefined, options: UseMatchEventsOptions = {}) {
  const {
    refreshInterval = 30000,
    timezone = Intl.DateTimeFormat().resolvedOptions().timeZone,
    date,
  } = options;

  const [detail, setDetail] = useState<MatchDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [source, setSource] = useState<DataSource | null>(null);
  const [snapshot, setSnapshot] = useState<SnapshotInfo | null>(null);
  /** Events that arrived since the previous poll (newest last). */
  const [newEvents, setNewEvents] = useState<MatchEvent[]>([]);
  const seenIds = useRef<Set<string>>(new Set());
  const firstLoad = useRef(true);

  const load = async (initial = false) => {
    if (!matchId) return;
    try {
      if (initial) setLoading(true);
      const payload = await fetchMatchDetail(matchId, { timezone, date });
      setDetail(payload);
      setSource(payload.source_);
      setSnapshot(snapshotInfo(payload) ?? null);
      setError(null);

      const incoming = payload.events || [];
      if (firstLoad.current) {
        seenIds.current = new Set(incoming.map((e) => e.id));
        firstLoad.current = false;
        setNewEvents([]);
      } else {
        const fresh = incoming.filter((e) => !seenIds.current.has(e.id));
        if (fresh.length) {
          fresh.forEach((e) => seenIds.current.add(e.id));
          setNewEvents(fresh);
        }
      }
    } catch (err) {
      console.error('Error loading match events:', err);
      setError(err instanceof Error ? err.message : 'Unknown error');
    } finally {
      if (initial) setLoading(false);
    }
  };

  useEffect(() => {
    firstLoad.current = true;
    seenIds.current = new Set();
    setDetail(null);
    load(true);
    const interval = setInterval(() => load(false), refreshInterval);
    return () => clearInterval(interval);
  }, [matchId, refreshInterval, timezone, date]);

  const events = detail?.events || [];

  /** Events grouped by side for a two-column timeline. */
  const bySide = useMemo(
    () => ({
      home: events.filter((e) => e.side === 'home'),
      away: events.filter((e) => e.side === 'away'),
    }),
    [events],
  );

  /** Visible match clock, e.g. "67'" or "HT". */
  const clockLabel = useMemo(() => {
    if (!detail) return '';
    const { match } = detail;
    if (match.status === 'halftime') return 'HT';
    if (match.status === 'finished') return 'FT';
    if (match.status === 'live') return match.minute > 0 ? `${match.minute}'` : 'LIVE';
    if (match.status === 'upcoming') return match.time || 'Scheduled';
    return match.state || '';
  }, [detail]);

  return {
    detail,
    match: detail?.match || null,
    events,
    summary: detail?.summary || null,
    scoreFromEvents: detail?.scoreFromEvents || null,
    bySide,
    clockLabel,
    loading,
    error,
    source,
    snapshot,
    newEvents,
    updatedAt: detail?.updatedAt || null,
    refetch: () => load(false),
    clearNewEvents: () => setNewEvents([]),
  };
}
