import { Activity, Info } from 'lucide-react';
import type { MomentumFactor, MomentumResponse } from '@shared/sports-core';

interface MomentumPanelProps {
  momentum: MomentumResponse | null;
  loading?: boolean;
  error?: string | null;
  source?: string | null;
  onRefresh?: () => void;
  homeName?: string;
  awayName?: string;
}

function confidenceLabel(value: number): { text: string; className: string } {
  if (value >= 66) return { text: 'High confidence', className: 'text-[#00ff88] bg-[#00ff88]/10' };
  if (value >= 34) return { text: 'Partial data', className: 'text-amber-400 bg-amber-400/10' };
  return { text: 'Limited data', className: 'text-gray-400 bg-white/5' };
}

/** Which inputs produced the reading, so the number is never unexplained. */
function SourceChips({ sources }: { sources: MomentumResponse['sources'] }) {
  const chips = [
    { on: sources.form, label: 'Recent form' },
    { on: sources.headToHead, label: 'Head to head' },
    { on: sources.inGame, label: 'In-game' },
  ];
  return (
    <div className="flex flex-wrap gap-1.5">
      {chips.map((chip) => (
        <span
          key={chip.label}
          className={`text-[10px] px-2 py-0.5 rounded-full border ${
            chip.on
              ? 'border-[#00ff88]/30 text-[#00ff88] bg-[#00ff88]/10'
              : 'border-slate-700 text-gray-500 bg-transparent line-through'
          }`}
          title={chip.on ? `${chip.label} included` : `${chip.label} unavailable`}
        >
          {chip.label}
        </span>
      ))}
    </div>
  );
}

/** One row of the "why" breakdown: signed bar plus the raw evidence. */
function FactorRow({ factor, homeName, awayName }: { factor: MomentumFactor; homeName: string; awayName: string }) {
  const magnitude = Math.min(Math.abs(factor.contribution) / 15, 1) * 50;
  const favoursHome = factor.contribution > 0;
  const favoursAway = factor.contribution < 0;
  const side = favoursHome ? homeName : favoursAway ? awayName : 'Level';

  return (
    <div className="py-2">
      <div className="flex items-baseline justify-between gap-2 mb-1">
        <span className="text-xs font-medium text-gray-300">{factor.label}</span>
        <span className={`text-[11px] font-mono ${favoursHome ? 'text-[#00ff88]' : favoursAway ? 'text-sky-400' : 'text-gray-500'}`}>
          {factor.contribution > 0 ? '+' : ''}
          {factor.contribution}
        </span>
      </div>
      {/* Centre line with the contribution growing left (away) or right (home). */}
      <div className="relative h-1.5 bg-[#0f172e] rounded-full overflow-hidden">
        <div className="absolute left-1/2 top-0 bottom-0 w-px bg-slate-600" />
        <div
          className={`absolute top-0 bottom-0 ${favoursHome ? 'bg-[#00ff88]' : 'bg-sky-400'}`}
          style={{
            left: favoursHome ? '50%' : `${50 - magnitude}%`,
            width: `${magnitude}%`,
          }}
        />
      </div>
      <p className="text-[11px] text-gray-500 mt-1 truncate" title={factor.detail}>
        {factor.detail}
        {side !== 'Level' ? <span className="text-gray-600"> · favours {side}</span> : null}
      </p>
    </div>
  );
}

export default function MomentumPanel({
  momentum,
  loading,
  error,
  source,
  onRefresh,
  homeName = 'Home',
  awayName = 'Away',
}: MomentumPanelProps) {
  const confidence = momentum ? confidenceLabel(momentum.confidence) : null;
  const homeScore = momentum?.home.score ?? 50;
  const awayScore = momentum?.away.score ?? 50;
  const homeLeads = homeScore > awayScore;

  return (
    <div className="bg-slate-900/50 rounded-2xl p-6 border border-slate-800">
      <div className="flex items-start justify-between gap-3 mb-4">
        <div className="flex items-center gap-2">
          <Activity className="w-4 h-4 text-[#00ff88]" />
          <h3 className="text-lg font-bold">Momentum</h3>
          <span
            className="text-[10px] uppercase tracking-wide px-1.5 py-0.5 rounded border border-amber-400/30 bg-amber-400/10 text-amber-300/90 cursor-help"
            title="Derived by this app from recent results, head-to-head and in-game pressure. Not a feed value from the data provider."
          >
            Derived
          </span>
        </div>
        <div className="flex items-center gap-2">
          {confidence && (
            <span className={`text-[10px] px-2 py-0.5 rounded-full ${confidence.className}`}>
              {confidence.text}
            </span>
          )}
          {onRefresh && (
            <button
              onClick={onRefresh}
              className="text-[11px] text-gray-400 hover:text-[#00ff88] transition"
              title="Refresh momentum"
            >
              Refresh
            </button>
          )}
        </div>
      </div>

      <p className="text-[11px] text-gray-500 mb-3">
        Calculated from recent form, head-to-head and live match pressure — not a provider figure.
      </p>

      {loading && !momentum ? (
        <div className="space-y-3 animate-pulse">
          <div className="h-3 bg-[#0f172e] rounded w-2/3" />
          <div className="h-10 bg-[#0f172e] rounded" />
          <div className="h-3 bg-[#0f172e] rounded w-1/2" />
        </div>
      ) : error && !momentum ? (
        <div className="text-sm text-gray-400">
          <p>{error}</p>
          <p className="text-xs text-gray-500 mt-1">
            Momentum builds from recent results once both teams have played this season.
          </p>
        </div>
      ) : momentum ? (
        <>
          {/* Split bar: home grows from the left, away from the right. */}
          <div className="mb-1 flex items-center justify-between text-xs text-gray-400">
            <span className="font-semibold text-white truncate">{homeName}</span>
            <span className="font-semibold text-white truncate text-right">{awayName}</span>
          </div>
          <div className="flex h-3 rounded-full overflow-hidden bg-[#0f172e] mb-1">
            <div className="bg-[#00ff88] transition-all duration-500" style={{ width: `${homeScore}%` }} />
            <div className="bg-sky-500 transition-all duration-500" style={{ width: `${awayScore}%` }} />
          </div>
          <div className="flex items-center justify-between text-[11px] font-mono mb-4">
            <span className={homeLeads ? 'text-[#00ff88]' : 'text-gray-400'}>{homeScore}</span>
            <span className="text-gray-600">{momentum.verdict}</span>
            <span className={!homeLeads && homeScore !== awayScore ? 'text-sky-400' : 'text-gray-400'}>
              {awayScore}
            </span>
          </div>

          {/* Form strip: the most legible single indicator. */}
          <div className="grid grid-cols-2 gap-3 mb-4">
            {([
              { name: homeName, side: momentum.home, accent: 'text-[#00ff88]' },
              { name: awayName, side: momentum.away, accent: 'text-sky-400' },
            ] as const).map(({ name, side, accent }) => (
              <div key={name} className="bg-[#0f172e] rounded-xl p-3">
                <p className="text-[10px] uppercase tracking-wide text-gray-500 mb-1">Last 5</p>
                <div className="flex items-center gap-1 mb-1">
                  {side.formString ? (
                    side.formString.split('').map((r, i) => (
                      <span
                        key={`${r}-${i}`}
                        className={`w-4 h-4 rounded-sm text-[9px] font-bold flex items-center justify-center ${
                          r === 'W'
                            ? 'bg-[#00ff88]/20 text-[#00ff88]'
                            : r === 'D'
                              ? 'bg-gray-500/20 text-gray-300'
                              : 'bg-red-500/20 text-red-400'
                        }`}
                      >
                        {r}
                      </span>
                    ))
                  ) : (
                    <span className="text-[11px] text-gray-500">No results</span>
                  )}
                </div>
                <p className={`text-[11px] ${accent}`}>
                  {side.formPoints} pts · {side.goalsFor}:{side.goalsAgainst}
                </p>
              </div>
            ))}
          </div>

          {momentum.factors.length > 0 && (
            <div className="border-t border-slate-800 pt-3">
              <div className="flex items-center gap-1.5 mb-1">
                <Info className="w-3 h-3 text-gray-500" />
                <span className="text-[11px] uppercase tracking-wide text-gray-500">Why</span>
              </div>
              {momentum.factors.map((factor) => (
                <FactorRow key={factor.key} factor={factor} homeName={homeName} awayName={awayName} />
              ))}
            </div>
          )}

          <div className="flex items-center justify-between mt-3 pt-3 border-t border-slate-800">
            <SourceChips sources={momentum.sources} />
            <span className="text-[10px] text-gray-600">
              {source ? `via ${source}` : ''}
            </span>
          </div>
        </>
      ) : null}
    </div>
  );
}
