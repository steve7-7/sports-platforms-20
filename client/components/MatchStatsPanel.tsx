import { useMemo, useState } from 'react';
import { Activity, BarChart3, ChevronDown, TrendingUp } from 'lucide-react';
import type { MatchStatRow, MatchStatisticsResponse } from '@shared/sports-core';

interface MatchStatsPanelProps {
  stats: MatchStatisticsResponse | null;
  loading?: boolean;
  error?: string | null;
  source?: string | null;
  onRefresh?: () => void;
  /** Fallback names when the provider omits team objects. */
  homeName?: string;
  awayName?: string;
}

/** Which rows are shown before the user asks for everything. */
const PRIMARY_KEYS = [
  'possession',
  'shotsTotal',
  'shotsOnTarget',
  'corners',
  'fouls',
  'yellowCards',
  'redCards',
  'passesCompleted',
  'passesAccuracy',
  'expectedGoals',
];

function formatValue(row: MatchStatRow, value: number): string {
  if (row.unit === 'percent') return `${value}%`;
  if (row.unit === 'decimal') return value.toFixed(2);
  return String(value);
}

function StatRow({ row }: { row: MatchStatRow }) {
  const total = row.home + row.away;
  // With no data on either side the bar sits at half, which reads as neutral
  // rather than falsely favouring the home team.
  const homePct = total > 0 ? (row.home / total) * 100 : 50;
  const homeLeads = row.home > row.away;
  const awayLeads = row.away > row.home;

  return (
    <div className="py-2.5">
      <div className="flex items-center justify-between gap-2 mb-1.5">
        <span
          className={`text-sm font-semibold tabular-nums w-12 text-left ${
            homeLeads ? 'text-[#00ff88]' : 'text-slate-300'
          }`}
        >
          {formatValue(row, row.home)}
        </span>
        <span className="text-xs text-slate-400 text-center flex-1 flex items-center justify-center gap-1">
          {row.label}
          {row.derived && (
            <span
              className="text-[9px] uppercase tracking-wide px-1 py-px rounded bg-slate-700/70 text-slate-400"
              title="Calculated from the other statistics"
            >
              calc
            </span>
          )}
        </span>
        <span
          className={`text-sm font-semibold tabular-nums w-12 text-right ${
            awayLeads ? 'text-[#00ff88]' : 'text-slate-300'
          }`}
        >
          {formatValue(row, row.away)}
        </span>
      </div>
      <div className="flex h-1.5 rounded-full overflow-hidden bg-slate-800">
        <div
          className={`h-full transition-all duration-500 ${homeLeads ? 'bg-[#00ff88]' : 'bg-slate-500'}`}
          style={{ width: `${homePct}%` }}
        />
        <div
          className={`h-full transition-all duration-500 ${awayLeads ? 'bg-cyan-400' : 'bg-slate-600'}`}
          style={{ width: `${100 - homePct}%` }}
        />
      </div>
    </div>
  );
}

export default function MatchStatsPanel({
  stats,
  loading,
  error,
  source,
  onRefresh,
  homeName,
  awayName,
}: MatchStatsPanelProps) {
  const [showAll, setShowAll] = useState(false);

  const { primary, extra } = useMemo(() => {
    const rows = stats?.rows || [];
    return {
      primary: rows.filter((r) => PRIMARY_KEYS.includes(r.key)),
      extra: rows.filter((r) => !PRIMARY_KEYS.includes(r.key)),
    };
  }, [stats]);

  const home = stats?.teams.home.name || homeName || 'Home';
  const away = stats?.teams.away.name || awayName || 'Away';
  const visible = showAll ? [...primary, ...extra] : primary;
  const hasRows = visible.length > 0;

  return (
    <section className="bg-slate-900/50 rounded-2xl border border-slate-800 p-6">
      <div className="flex items-center justify-between gap-3 mb-4">
        <h2 className="text-xl font-bold flex items-center gap-2">
          <BarChart3 className="w-5 h-5 text-[#00ff88]" />
          Match Statistics
          {loading && <Activity className="w-4 h-4 animate-pulse text-slate-500" />}
        </h2>
        <div className="flex items-center gap-2 text-[11px] text-slate-400">
          {source && <span className="uppercase tracking-wide">{source}</span>}
          {onRefresh && (
            <button
              type="button"
              onClick={onRefresh}
              className="px-2 py-1 rounded bg-slate-800 border border-slate-700 hover:border-[#00ff88]/60 hover:text-[#00ff88] transition-colors"
            >
              Refresh
            </button>
          )}
        </div>
      </div>

      {hasRows ? (
        <>
          <div className="flex items-center justify-between text-xs font-semibold text-slate-300 mb-2 pb-2 border-b border-slate-800">
            <span className="truncate max-w-[42%]">{home}</span>
            <span className="truncate max-w-[42%] text-right">{away}</span>
          </div>

          <div className="divide-y divide-slate-800/60">
            {visible.map((row) => (
              <StatRow key={row.key} row={row} />
            ))}
          </div>

          {extra.length > 0 && (
            <button
              type="button"
              onClick={() => setShowAll((v) => !v)}
              className="mt-4 w-full flex items-center justify-center gap-1.5 text-xs text-slate-400 hover:text-[#00ff88] transition-colors py-2"
            >
              <ChevronDown className={`w-3.5 h-3.5 transition-transform ${showAll ? 'rotate-180' : ''}`} />
              {showAll ? 'Show key stats' : `Show all ${visible.length + extra.length} statistics`}
            </button>
          )}

          {!showAll && extra.length === 0 && stats?.rows.some((r) => r.derived) && (
            <p className="mt-3 text-[10px] text-slate-500 flex items-center gap-1">
              <TrendingUp className="w-3 h-3" />
              Rows marked “calc” are computed from the provider’s raw numbers.
            </p>
          )}
        </>
      ) : error ? (
        <p className="text-sm text-amber-200/90 bg-amber-500/10 border border-amber-500/30 rounded-lg p-3">
          {error}
        </p>
      ) : (
        <p className="text-sm text-slate-400">
          {loading
            ? 'Loading statistics…'
            : 'Statistics appear once the provider publishes them — usually a few minutes after kick-off.'}
        </p>
      )}
    </section>
  );
}
