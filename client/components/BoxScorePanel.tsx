import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, ChevronDown, LayoutGrid, Star, UserRound } from 'lucide-react';
import type { BoxScorePlayer, BoxScoreResponse, BoxScoreTeam } from '@shared/sports-core';

interface BoxScorePanelProps {
  boxScore: BoxScoreResponse | null;
  loading?: boolean;
  error?: string | null;
  source?: string | null;
  onRefresh?: () => void;
}

type MetricKey =
  | 'rating'
  | 'minutes'
  | 'goals'
  | 'assists'
  | 'shots'
  | 'passes'
  | 'passPct'
  | 'keyPasses'
  | 'tackles'
  | 'duels'
  | 'ratingOnly';

const METRICS: Array<{ key: MetricKey; label: string; short: string; title: string }> = [
  { key: 'rating', label: 'Rating', short: 'RTG', title: 'Match rating' },
  { key: 'minutes', label: 'Minutes', short: 'MIN', title: 'Minutes played' },
  { key: 'goals', label: 'Goals', short: 'G', title: 'Goals scored' },
  { key: 'assists', label: 'Assists', short: 'A', title: 'Assists' },
  { key: 'shots', label: 'Shots (on target)', short: 'SH', title: 'Shots (on target)' },
  { key: 'passes', label: 'Passes', short: 'PAS', title: 'Passes completed / attempted' },
  { key: 'passPct', label: 'Pass %', short: 'P%', title: 'Passing accuracy' },
  { key: 'keyPasses', label: 'Key passes', short: 'KP', title: 'Key passes' },
  { key: 'tackles', label: 'Tackles', short: 'TKL', title: 'Tackles' },
  { key: 'duels', label: 'Duels won', short: 'DUE', title: 'Duels won / contested' },
  { key: 'ratingOnly', label: 'Rating', short: 'RTG', title: 'Match rating' },
];

function metricValue(player: BoxScorePlayer, metric: MetricKey): string {
  switch (metric) {
    case 'rating':
    case 'ratingOnly':
      return player.matchRating != null ? player.matchRating.toFixed(2) : '—';
    case 'minutes':
      return `${player.minutesPlayed}'`;
    case 'goals':
      return String(player.goals);
    case 'assists':
      return String(player.assists);
    case 'shots':
      return `${player.shotsTotal} (${player.shotsOnTarget})`;
    case 'passes':
      return `${player.passesCompleted}/${player.passesTotal}`;
    case 'passPct':
      return player.passAccuracy != null ? `${Math.round(player.passAccuracy)}%` : '—';
    case 'keyPasses':
      return String(player.keyPasses);
    case 'tackles':
      return String(player.tackles);
    case 'duels':
      return `${player.duelsWon}/${player.duelsTotal}`;
    default:
      return '—';
  }
}

function ratingTone(rating?: number): string {
  if (rating == null) return 'text-slate-500';
  if (rating >= 8) return 'text-[#00ff88] font-bold';
  if (rating >= 7) return 'text-green-400';
  if (rating >= 6) return 'text-yellow-400';
  return 'text-red-400';
}

function PlayerRow({ player, showExtras }: { player: BoxScorePlayer; showExtras: boolean }) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <tr
        className={`border-b border-slate-800/60 hover:bg-slate-800/30 transition-colors ${
          player.isSubstitute ? 'text-slate-400' : 'text-slate-200'
        }`}
      >
        <td className="py-2 pl-1 pr-1 w-6 text-[10px] text-slate-500 tabular-nums">{player.shirtNumber ?? ''}</td>
        <td className="py-2 pr-2">
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            className="flex items-center gap-1.5 text-left hover:text-[#00ff88] transition-colors max-w-[150px] sm:max-w-none"
          >
            <span className="truncate text-sm">{player.name}</span>
            {player.isCaptain && (
              <span className="text-[9px] border border-slate-600 rounded px-1 text-slate-400 shrink-0">C</span>
            )}
            {player.goals > 0 && (
              <span className="text-[10px] text-green-400 shrink-0" title={`${player.goals} goal(s)`}>
                ⚽{player.goals > 1 ? player.goals : ''}
              </span>
            )}
            {player.assists > 0 && (
              <span className="text-[10px] text-cyan-400 shrink-0" title={`${player.assists} assist(s)`}>
                🅰{player.assists > 1 ? player.assists : ''}
              </span>
            )}
            {player.yellowCards > 0 && <span className="w-2 h-3 bg-yellow-400 rounded-sm shrink-0" title="Yellow card" />}
            {player.redCards > 0 && <span className="w-2 h-3 bg-red-500 rounded-sm shrink-0" title="Red card" />}
            <ChevronDown
              className={`w-3 h-3 text-slate-600 shrink-0 transition-transform ${open ? 'rotate-180' : ''}`}
            />
          </button>
          {player.id != null && (
            <Link
              to={`/player/${player.id}`}
              onClick={(e) => e.stopPropagation()}
              className="ml-1 text-[10px] text-slate-600 hover:text-[#00ff88] transition-colors inline-block align-middle"
              title={`Open ${player.name}'s profile`}
            >
              profile →
            </Link>
          )}
        </td>
        <td className={`py-2 px-1 text-center text-xs tabular-nums ${ratingTone(player.matchRating)}`}>
          {metricValue(player, 'rating')}
        </td>
        <td className="py-2 px-1 text-center text-xs tabular-nums">{player.minutesPlayed}&apos;</td>
        <td className="py-2 px-1 text-center text-xs tabular-nums">{player.goals}</td>
        <td className="py-2 px-1 text-center text-xs tabular-nums">{player.assists}</td>
        <td className="py-2 px-1 text-center text-xs tabular-nums whitespace-nowrap">
          {player.shotsTotal}
          <span className="text-slate-500">({player.shotsOnTarget})</span>
        </td>
        <td className="py-2 px-1 text-center text-xs tabular-nums whitespace-nowrap">
          {player.passesCompleted}
          <span className="text-slate-500">/{player.passesTotal}</span>
        </td>
      </tr>

      {open && showExtras && (
        <tr className="bg-slate-950/40">
          <td colSpan={8} className="px-3 py-3">
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-x-4 gap-y-1.5">
              {[
                { label: 'Key passes', value: String(player.keyPasses) },
                { label: 'Tackles', value: String(player.tackles) },
                { label: 'Interceptions', value: String(player.interceptions) },
                { label: 'Duels won', value: `${player.duelsWon}/${player.duelsTotal}` },
                { label: 'Dribbles', value: String(player.dribblesSuccessful) },
                { label: 'Fouls committed', value: String(player.foulsCommitted) },
                { label: 'Fouls won', value: String(player.foulsWon) },
                ...(player.saves > 0 ? [{ label: 'Saves', value: String(player.saves) }] : []),
                ...(player.expectedGoals != null
                  ? [{ label: 'xG', value: player.expectedGoals.toFixed(2) }]
                  : []),
                ...(player.expectedAssists != null
                  ? [{ label: 'xA', value: player.expectedAssists.toFixed(2) }]
                  : []),
                ...player.extra.map((e) => ({
                  label: e.label,
                  value: e.display ?? (e.isRate ? `${e.value}%` : String(e.value)),
                })),
              ]
                .slice(0, 24)
                .map((item) => (
                  <div key={`${player.id ?? player.name}-${item.label}`} className="flex items-baseline justify-between gap-2 text-[11px]">
                    <span className="text-slate-500 truncate">{item.label}</span>
                    <span className="text-slate-300 tabular-nums shrink-0">{item.value}</span>
                  </div>
                ))}
            </div>
          </td>
        </tr>
      )}
    </>
  );
}

function TeamTable({ team, defaultOpen }: { team: BoxScoreTeam; defaultOpen: boolean }) {
  const [open, setOpen] = useState(defaultOpen);
  const [showSubs, setShowSubs] = useState(true);

  const starters = team.players.filter((p) => !p.isSubstitute);
  const subs = team.players.filter((p) => p.isSubstitute);
  const shown = showSubs ? team.players : starters;

  return (
    <div>
      <div className="flex items-center justify-between gap-2 mb-1.5">
        <div className="flex items-center gap-2 min-w-0">
          {team.logo && <img src={team.logo} alt={team.name} className="w-5 h-5 object-contain shrink-0" />}
          <h3 className="font-semibold text-sm truncate">{team.name}</h3>
          <span className="text-[10px] text-slate-500 shrink-0">
            {starters.length} XI{subs.length ? ` · ${subs.length} subs` : ''}
          </span>
        </div>
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="text-slate-400 hover:text-[#00ff88] text-[11px] flex items-center gap-1 shrink-0"
        >
          {open ? 'Hide' : 'Show'}
          <ChevronDown className={`w-3 h-3 transition-transform ${open ? 'rotate-180' : ''}`} />
        </button>
      </div>

      {open && (
        <>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-[10px] uppercase tracking-wide text-slate-500 border-b border-slate-800">
                  <th className="text-left py-1.5 font-medium w-6">#</th>
                  <th className="text-left py-1.5 font-medium">Player</th>
                  <th className="text-center py-1.5 font-medium">RTG</th>
                  <th className="text-center py-1.5 font-medium">MIN</th>
                  <th className="text-center py-1.5 font-medium">G</th>
                  <th className="text-center py-1.5 font-medium">A</th>
                  <th className="text-center py-1.5 font-medium" title="Shots (on target)">SH</th>
                  <th className="text-center py-1.5 font-medium" title="Passes completed / attempted">PAS</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((player) => (
                  <PlayerRow key={`${player.id ?? player.name}-${player.shirtNumber ?? ''}`} player={player} showExtras />
                ))}
              </tbody>
            </table>
          </div>
          {subs.length > 0 && (
            <button
              type="button"
              onClick={() => setShowSubs((v) => !v)}
              className="mt-2 text-[11px] text-slate-500 hover:text-[#00ff88]"
            >
              {showSubs ? `Hide ${subs.length} substitutes` : `Show ${subs.length} substitutes`}
            </button>
          )}
        </>
      )}
    </div>
  );
}

export default function BoxScorePanel({ boxScore, loading, error, source, onRefresh }: BoxScorePanelProps) {
  const [open, setOpen] = useState(true);

  const teams = useMemo(
    () => [boxScore?.home, boxScore?.away].filter((t): t is BoxScoreTeam => Boolean(t)),
    [boxScore],
  );

  const topRated = useMemo(() => {
    const players = teams.flatMap((t) => t.players);
    return players
      .filter((p) => p.matchRating != null)
      .sort((a, b) => (b.matchRating ?? 0) - (a.matchRating ?? 0))[0];
  }, [teams]);

  return (
    <section className="bg-slate-900/50 rounded-2xl border border-slate-800 overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="w-full flex items-center justify-between gap-3 px-6 py-4 hover:bg-slate-800/30 transition-colors"
      >
        <div className="flex items-center gap-2">
          <LayoutGrid className="w-5 h-5 text-[#00ff88]" />
          <h2 className="text-xl font-bold">Player Box Score</h2>
          {topRated && (
            <span className="hidden sm:inline-flex items-center gap-1 text-[10px] uppercase tracking-wide px-2 py-0.5 rounded bg-yellow-500/10 text-yellow-300 border border-yellow-500/30">
              <Star className="w-3 h-3" /> {topRated.name}
            </span>
          )}
          {loading && <span className="text-[10px] uppercase px-2 py-0.5 rounded bg-slate-700 text-slate-300">loading</span>}
        </div>
        <div className="flex items-center gap-3 text-xs text-slate-400">
          {source && <span className="uppercase tracking-wide hidden sm:inline">{source}</span>}
          <ChevronDown className={`w-4 h-4 transition-transform ${open ? '' : '-rotate-90'}`} />
        </div>
      </button>

      {open && (
        <div className="px-6 pb-6">
          {teams.length ? (
            <div className="space-y-6">
              {teams.map((team, i) => (
                <TeamTable key={team.id ?? team.name} team={team} defaultOpen={i === 0} />
              ))}
              <div className="flex items-center justify-between gap-3 pt-1">
                <p className="text-[10px] text-slate-500 flex items-center gap-1">
                  <UserRound className="w-3 h-3" /> Tap a player for the full breakdown.
                </p>
                {onRefresh && (
                  <button
                    type="button"
                    onClick={onRefresh}
                    className="text-[11px] px-2 py-1 rounded bg-slate-800 border border-slate-700 hover:border-[#00ff88]/60 hover:text-[#00ff88] transition-colors"
                  >
                    Refresh
                  </button>
                )}
              </div>
            </div>
          ) : error ? (
            <div className="flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-200">
              <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
              <span>{error}</span>
            </div>
          ) : (
            <p className="text-sm text-slate-400">
              {loading ? 'Loading player statistics…' : 'Player box scores appear shortly after kick-off.'}
            </p>
          )}
        </div>
      )}

      {!open && teams.length > 0 && (
        <div className="px-6 pb-4 flex flex-wrap gap-1.5">
          {teams.flatMap((t) =>
            t.players
              .filter((p) => !p.isSubstitute && (p.goals > 0 || p.assists > 0))
              .slice(0, 6)
              .map((p) => (
                <span
                  key={`${t.id}-${p.id ?? p.name}-chip`}
                  className="text-[10px] px-1.5 py-0.5 rounded bg-slate-800 border border-slate-700 text-slate-300"
                >
                  {p.name} {p.goals > 0 && `⚽${p.goals}`} {p.assists > 0 && `🅰${p.assists}`}
                </span>
              )),
          )}
        </div>
      )}
    </section>
  );
}
