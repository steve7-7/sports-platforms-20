import { useMemo, useState } from 'react';
import { Activity, AlertCircle, Clock3, RefreshCw } from 'lucide-react';
import type { MatchDetailResponse, MatchEvent } from '@shared/sports-core';

type MatchEventSummary = MatchDetailResponse['summary'];
import TimelineEvent from './TimelineEvent';

interface MatchTimelineProps {
  events: MatchEvent[];
  /** Summary counts from the API (goals, cards, subs, VAR, penalties, injury-time). */
  summary?: MatchEventSummary | null;
  /** Events that arrived on the most recent poll. */
  newEvents?: MatchEvent[];
  /** Poll again now. */
  onRefresh?: () => void;
  loading?: boolean;
  error?: string | null;
  /** Data leg that served this payload. */
  source?: string | null;
  updatedAt?: string | null;
}

type Filter = 'all' | 'goals' | 'cards' | 'subs' | 'var';

const FILTERS: { id: Filter; label: string }[] = [
  { id: 'all', label: 'All events' },
  { id: 'goals', label: 'Goals' },
  { id: 'cards', label: 'Cards' },
  { id: 'subs', label: 'Subs' },
  { id: 'var', label: 'VAR' },
];

function matchesFilter(event: MatchEvent, filter: Filter) {
  switch (filter) {
    case 'goals':
      return ['goal', 'ownGoal', 'penalty', 'missedPenalty'].includes(event.type);
    case 'cards':
      return event.type === 'yellowCard' || event.type === 'redCard';
    case 'subs':
      return event.type === 'substitution';
    case 'var':
      return event.type.startsWith('var');
    default:
      return true;
  }
}

function StatChip({ label, value, accent }: { label: string; value: number; accent?: string }) {
  return (
    <div className="flex flex-col items-center px-3 py-2 rounded-lg bg-slate-800/60 border border-slate-700/60 min-w-[64px]">
      <span className={`text-lg font-bold leading-none ${accent || 'text-white'}`}>{value}</span>
      <span className="text-[10px] uppercase tracking-wide text-slate-400 mt-1">{label}</span>
    </div>
  );
}

export default function MatchTimeline({
  events,
  summary,
  newEvents = [],
  onRefresh,
  loading = false,
  error = null,
  source = null,
  updatedAt = null,
}: MatchTimelineProps) {
  const [filter, setFilter] = useState<Filter>('all');
  const newIds = useMemo(() => new Set(newEvents.map((e) => e.id)), [newEvents]);

  const visible = useMemo(() => {
    const filtered = events.filter((e) => matchesFilter(e, filter));
    // Newest first so the latest action is at the top of the feed.
    return [...filtered].sort((a, b) => b.minute - a.minute || b.addedTime - a.addedTime);
  }, [events, filter]);

  const counts = summary || {
    total: events.length,
    goals: events.filter((e) => ['goal', 'ownGoal', 'penalty'].includes(e.type)).length,
    yellowCards: events.filter((e) => e.type === 'yellowCard').length,
    redCards: events.filter((e) => e.type === 'redCard').length,
    substitutions: events.filter((e) => e.type === 'substitution').length,
    varDecisions: events.filter((e) => e.type.startsWith('var')).length,
    penalties: events.filter((e) => e.type === 'penalty' || e.type === 'missedPenalty' || e.type === 'varPenalty').length,
    injuryTimeEvents: events.filter((e) => e.addedTime > 0).length,
  };

  return (
    <div className="bg-slate-900/50 rounded-2xl p-6 sm:p-8 border border-slate-800">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
        <h2 className="text-xl sm:text-2xl font-bold flex items-center gap-2">
          <Activity className="w-5 h-5 text-[#00ff88]" />
          Live Events
          {loading && <RefreshCw className="w-4 h-4 animate-spin text-slate-500" />}
        </h2>
        <div className="flex items-center gap-2 text-xs text-slate-400">
          {source && (
            <span className="px-2 py-1 rounded bg-slate-800 border border-slate-700 uppercase tracking-wide">
              {source}
            </span>
          )}
          {updatedAt && <span>updated {new Date(updatedAt).toLocaleTimeString()}</span>}
          {onRefresh && (
            <button
              type="button"
              onClick={onRefresh}
              className="px-2.5 py-1 rounded bg-slate-800 border border-slate-700 hover:border-[#00ff88]/60 hover:text-[#00ff88] transition-colors"
            >
              Refresh
            </button>
          )}
        </div>
      </div>

      {/* Summary strip */}
      <div className="flex flex-wrap gap-2 mb-5">
        <StatChip label="Goals" value={counts.goals} accent="text-green-400" />
        <StatChip label="YC" value={counts.yellowCards} accent="text-yellow-400" />
        <StatChip label="RC" value={counts.redCards} accent="text-red-400" />
        <StatChip label="Subs" value={counts.substitutions} accent="text-cyan-400" />
        <StatChip label="VAR" value={counts.varDecisions} accent="text-purple-300" />
        <StatChip label="Pens" value={counts.penalties} accent="text-orange-400" />
        <StatChip label="+Time" value={counts.injuryTimeEvents} accent="text-[#00ff88]" />
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-1.5 mb-6">
        {FILTERS.map((f) => (
          <button
            key={f.id}
            type="button"
            onClick={() => setFilter(f.id)}
            className={`text-xs px-3 py-1.5 rounded-full border transition-colors ${
              filter === f.id
                ? 'bg-[#00ff88] text-slate-950 border-[#00ff88] font-semibold'
                : 'bg-transparent text-slate-400 border-slate-700 hover:border-slate-500'
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {error && !events.length ? (
        <div className="flex items-start gap-2 rounded-lg border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-300">
          <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
          <span>{error}</span>
        </div>
      ) : visible.length === 0 ? (
        <div className="flex items-center gap-2 text-sm text-slate-400 py-8 justify-center">
          <Clock3 className="w-4 h-4" />
          {events.length === 0
            ? 'No events yet — goals, cards, substitutions and VAR checks appear here as they happen.'
            : 'No events match this filter.'}
        </div>
      ) : (
        <div className="relative">
          <div className="absolute left-[26px] top-0 bottom-0 w-[2px] bg-gradient-to-b from-[#00ff88]/40 via-slate-700 to-transparent" />
          <div className="space-y-1">
            {visible.map((event) => (
              <TimelineEvent key={event.id} event={event} isNew={newIds.has(event.id)} compact />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
