import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import type { PlayerMarketValue, PlayerSeasonRow } from '@shared/sports-core';
import { usePlayer } from '@/hooks/usePlayer';

const POSITION_COLOURS: Record<string, string> = {
  Goalkeeper: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  Defender: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
  Midfielder: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  Forward: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
};

function Card({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={`bg-[#0f172e] border border-[#1e2940] rounded-2xl p-5 ${className}`}>{children}</div>
  );
}

function SectionTitle({ children, hint }: { children: React.ReactNode; hint?: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3 mb-4">
      <h2 className="text-lg font-bold">{children}</h2>
      {hint && <span className="text-[11px] text-gray-500">{hint}</span>}
    </div>
  );
}

function Stat({ label, value, sub }: { label: string; value: string | number; sub?: string }) {
  return (
    <div className="bg-[#0a1128] border border-[#1e2940] rounded-xl px-3 py-2.5">
      <div className="text-[10px] uppercase tracking-wide text-gray-500">{label}</div>
      <div className="text-xl font-bold tabular-nums leading-tight">{value}</div>
      {sub && <div className="text-[10px] text-gray-500">{sub}</div>}
    </div>
  );
}

/** Dates arrive normalised as ISO; show them the way a reader expects. */
function formatDate(value: string | undefined): string {
  if (!value) return '—';
  const m = value.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return value; // already human, or a season label like "24/25"
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const month = months[Number.parseInt(m[2], 10) - 1];
  if (!month) return value;
  return `${month} ${Number.parseInt(m[3], 10)}, ${m[1]}`;
}

function formatMoney(value: number | undefined, currency?: string): string {
  if (value == null || !Number.isFinite(value)) return '—';
  const sym = currency || '€';
  if (value >= 1_000_000) return `${sym}${(value / 1_000_000).toFixed(1)}M`;
  if (value >= 1_000) return `${sym}${Math.round(value / 1_000)}K`;
  return `${sym}${value}`;
}

/** Career totals win over single-season numbers when both exist. */
function SeasonTable({ rows, title, hint }: { rows: PlayerSeasonRow[]; title: string; hint?: string }) {
  const [showAll, setShowAll] = useState(false);
  const sorted = useMemo(
    () =>
      [...rows].sort((a, b) => {
        const sa = Number.parseInt(a.season ?? '0', 10) || 0;
        const sb = Number.parseInt(b.season ?? '0', 10) || 0;
        if (sa !== sb) return sb - sa;
        return b.gamesPlayed - a.gamesPlayed;
      }),
    [rows],
  );
  const visible = showAll ? sorted : sorted.slice(0, 10);

  if (!sorted.length) {
    return (
      <Card>
        <SectionTitle hint={hint}>{title}</SectionTitle>
        <p className="text-sm text-gray-500">No season statistics published for this player yet.</p>
      </Card>
    );
  }

  return (
    <Card>
      <SectionTitle hint={hint}>{title}</SectionTitle>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-[10px] uppercase tracking-wide text-gray-500 border-b border-[#1e2940]">
              <th className="text-left py-2 pr-2 font-medium">Season</th>
              <th className="text-left py-2 pr-2 font-medium">Club</th>
              <th className="text-left py-2 pr-2 font-medium">Competition</th>
              <th className="text-right py-2 px-2 font-medium">Apps</th>
              <th className="text-right py-2 px-2 font-medium">Min</th>
              <th className="text-right py-2 px-2 font-medium">G</th>
              <th className="text-right py-2 px-2 font-medium">A</th>
              <th className="text-right py-2 px-2 font-medium">YC</th>
              <th className="text-right py-2 pl-2 font-medium">RC</th>
            </tr>
          </thead>
          <tbody>
            {visible.map((r, i) => (
              <tr
                key={`${r.season ?? 'x'}-${r.club}-${r.league ?? ''}-${i}`}
                className="border-b border-[#141d33] last:border-0 hover:bg-[#131c33] transition-colors"
              >
                <td className="py-2 pr-2 tabular-nums text-gray-300">{r.season ?? '—'}</td>
                <td className="py-2 pr-2 truncate max-w-[9rem]" title={r.club}>
                  {r.club}
                </td>
                <td className="py-2 pr-2 text-gray-400 truncate max-w-[11rem]" title={r.league ?? r.type}>
                  {r.league ?? r.type ?? '—'}
                </td>
                <td className="py-2 px-2 text-right tabular-nums">{r.gamesPlayed}</td>
                <td className="py-2 px-2 text-right tabular-nums text-gray-400">{r.minutesPlayed}</td>
                <td className="py-2 px-2 text-right tabular-nums font-semibold text-[#00ff88]">{r.goals}</td>
                <td className="py-2 px-2 text-right tabular-nums text-cyan-300">{r.assists}</td>
                <td className="py-2 px-2 text-right tabular-nums text-gray-400">{r.yellowCards}</td>
                <td className="py-2 pl-2 text-right tabular-nums text-gray-400">{r.redCards}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {sorted.length > 10 && (
        <button
          onClick={() => setShowAll((v) => !v)}
          className="mt-3 text-[11px] text-gray-400 hover:text-[#00ff88] transition"
        >
          {showAll ? 'Show less' : `Show all ${sorted.length} rows`}
        </button>
      )}
    </Card>
  );
}

function MarketValueSpark({ points }: { points: PlayerMarketValue[] }) {
  const series = useMemo(
    () => points.filter((p) => p.value != null && Number.isFinite(p.value)).slice(-24),
    [points],
  );
  if (series.length < 2) return null;

  const values = series.map((p) => p.value as number);
  const max = Math.max(...values);
  const min = Math.min(...values);
  const span = max - min || 1;
  const w = 260;
  const h = 56;
  const path = series
    .map((p, i) => {
      const x = (i / (series.length - 1)) * w;
      const y = h - (((p.value as number) - min) / span) * (h - 4) - 2;
      return `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');
  const last = series[series.length - 1];
  const first = series[0];
  const rising = (last.value as number) >= (first.value as number);

  return (
    <div>
      <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-14" role="img" aria-label="Market value trend">
        <path d={path} fill="none" stroke={rising ? '#00ff88' : '#f87171'} strokeWidth="2" strokeLinejoin="round" />
      </svg>
      <div className="flex items-center justify-between text-[10px] text-gray-500 mt-1">
        <span>{formatDate(first.recordedDate)}</span>
        <span className={rising ? 'text-[#00ff88]' : 'text-red-400'}>
          {formatMoney(first.value, first.currency)} → {formatMoney(last.value, last.currency)}
        </span>
        <span>{formatDate(last.recordedDate)}</span>
      </div>
    </div>
  );
}

function LoadingSkeleton() {
  return (
    <div className="max-w-7xl mx-auto px-4 py-10 space-y-4 animate-pulse">
      <div className="h-8 bg-[#0f172e] rounded w-1/3" />
      <div className="h-4 bg-[#0f172e] rounded w-1/4" />
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 pt-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="h-16 bg-[#0f172e] rounded-xl" />
        ))}
      </div>
      <div className="h-64 bg-[#0f172e] rounded-2xl" />
    </div>
  );
}

export default function Player() {
  const { playerId } = useParams();
  const { player, loading, error, source, refetch } = usePlayer(playerId);
  const [tab, setTab] = useState<'seasons' | 'career' | 'transfers'>('seasons');

  if (!playerId) {
    return (
      <div className="min-h-screen bg-[#0a1128] text-white flex items-center justify-center">
        <p className="text-gray-400">No player specified.</p>
      </div>
    );
  }

  const positionColour = player?.profile?.positionMain
    ? POSITION_COLOURS[player.profile.positionMain] ?? 'bg-slate-500/15 text-slate-300 border-slate-500/30'
    : '';

  return (
    <div className="min-h-screen bg-[#0a1128] text-white">
      <header className="bg-[#0f172e] border-b border-[#1e2940] py-6">
        <div className="max-w-7xl mx-auto px-4">
          <Link to="/" className="text-[11px] text-gray-400 hover:text-[#00ff88] transition">
            ← Back to matches
          </Link>
          <div className="flex items-start justify-between gap-4 mt-2">
            <div className="min-w-0">
              <h1 className="text-3xl md:text-4xl font-black truncate">
                {player?.name ?? (loading ? 'Loading…' : `Player ${playerId}`)}
              </h1>
              {player?.fullName && player.fullName !== player.name && (
                <p className="text-gray-400 text-sm truncate">{player.fullName}</p>
              )}
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {source === 'snapshot' && (
                <span
                  className="text-[10px] uppercase tracking-wide px-2 py-0.5 rounded border border-amber-400/30 bg-amber-400/10 text-amber-300/90 cursor-help"
                  title="Served from a saved snapshot because the provider is unreachable. Figures may be stale."
                >
                  Snapshot
                </span>
              )}
              <button
                onClick={refetch}
                className="text-[11px] text-gray-400 hover:text-[#00ff88] transition"
                title="Refresh player"
              >
                Refresh
              </button>
            </div>
          </div>
        </div>
      </header>

      {loading && !player ? (
        <LoadingSkeleton />
      ) : error && !player ? (
        <main className="max-w-7xl mx-auto px-4 py-16">
          <Card className="text-center py-12">
            <p className="text-lg font-semibold mb-2">Player profile unavailable</p>
            <p className="text-sm text-gray-400 max-w-lg mx-auto">{error}</p>
            <p className="text-xs text-gray-500 mt-3">
              Player detail is looked up by provider id. If you followed a link, the id may belong to a match that was
              never published by the provider.
            </p>
            <button
              onClick={refetch}
              className="mt-5 px-4 py-2 rounded-lg bg-[#00ff88] text-black font-semibold text-sm hover:bg-[#00e67a] transition"
            >
              Try again
            </button>
          </Card>
        </main>
      ) : player ? (
        <main className="max-w-7xl mx-auto px-4 py-8 space-y-5">
          {/* Identity + key numbers */}
          <div className="grid gap-4 md:grid-cols-[1.4fr_1fr]">
            <Card>
              <div className="flex items-start gap-4">
                {player.logo ? (
                  <img
                    src={player.logo}
                    alt={player.name}
                    className="w-20 h-20 rounded-full object-cover bg-[#0a1128] border border-[#1e2940]"
                    onError={(e) => {
                      (e.currentTarget as HTMLImageElement).style.display = 'none';
                    }}
                  />
                ) : (
                  <div className="w-20 h-20 rounded-full bg-[#0a1128] border border-[#1e2940] flex items-center justify-center text-2xl font-bold text-gray-600">
                    {player.name.slice(0, 1)}
                  </div>
                )}
                <div className="min-w-0 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    {player.profile?.positionMain && (
                      <span className={`text-[11px] px-2 py-0.5 rounded-full border ${positionColour}`}>
                        {player.profile.positionMain}
                      </span>
                    )}
                    {player.profile?.club && (
                      <span className="text-[11px] text-gray-300">{player.profile.club}</span>
                    )}
                  </div>
                  <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-[11px] text-gray-400">
                    {player.profile?.birthDate && (
                      <div>
                        <dt className="inline text-gray-500">Born </dt>
                        <dd className="inline text-gray-300">{formatDate(player.profile.birthDate)}</dd>
                      </div>
                    )}
                    {player.profile?.birthPlace && (
                      <div>
                        <dt className="inline text-gray-500">From </dt>
                        <dd className="inline text-gray-300">{player.profile.birthPlace}</dd>
                      </div>
                    )}
                    {player.profile?.citizenship && (
                      <div>
                        <dt className="inline text-gray-500">Citizenship </dt>
                        <dd className="inline text-gray-300">{player.profile.citizenship}</dd>
                      </div>
                    )}
                    {player.profile?.height && (
                      <div>
                        <dt className="inline text-gray-500">Height </dt>
                        <dd className="inline text-gray-300">{player.profile.height}</dd>
                      </div>
                    )}
                    {player.profile?.foot && (
                      <div>
                        <dt className="inline text-gray-500">Foot </dt>
                        <dd className="inline text-gray-300 capitalize">{player.profile.foot}</dd>
                      </div>
                    )}
                    {player.profile?.contractExpiry && (
                      <div>
                        <dt className="inline text-gray-500">Contract </dt>
                        <dd className="inline text-gray-300">{formatDate(player.profile.contractExpiry)}</dd>
                      </div>
                    )}
                    {player.profile?.positionSecondary && (
                      <div className="col-span-2">
                        <dt className="inline text-gray-500">Also plays </dt>
                        <dd className="inline text-gray-300">{player.profile.positionSecondary}</dd>
                      </div>
                    )}
                  </dl>
                </div>
              </div>
            </Card>

            <Card>
              <SectionTitle hint="all competitions">Career to date</SectionTitle>
              {player.totals ? (
                <div className="grid grid-cols-3 gap-2">
                  <Stat label="Apps" value={player.totals.gamesPlayed} />
                  <Stat label="Goals" value={player.totals.goals} />
                  <Stat label="Assists" value={player.totals.assists} />
                  <Stat
                    label="Minutes"
                    value={player.totals.minutesPlayed.toLocaleString()}
                    sub={
                      player.totals.gamesPlayed
                        ? `${Math.round(player.totals.minutesPlayed / player.totals.gamesPlayed)} per app`
                        : undefined
                    }
                  />
                  <Stat label="Clean sheets" value={player.totals.cleanSheets} />
                  <Stat
                    label="Cards"
                    value={`${player.totals.yellowCards}/${player.totals.redCards}`}
                    sub="yellow / red"
                  />
                </div>
              ) : (
                <p className="text-sm text-gray-500">No career totals published yet.</p>
              )}
            </Card>
          </div>

          {/* Per-match / per-season / transfers */}
          <div className="flex gap-2">
            {(
              [
                ['seasons', `By season${player.seasons.length ? ` (${player.seasons.length})` : ''}`],
                ['career', `By club${player.career.length ? ` (${player.career.length})` : ''}`],
                ['transfers', `Transfers${player.transfers.length ? ` (${player.transfers.length})` : ''}`],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                onClick={() => setTab(key)}
                className={`px-3 py-1.5 rounded-lg text-sm transition-colors ${
                  tab === key
                    ? 'bg-[#00ff88] text-black font-semibold'
                    : 'bg-[#0f172e] border border-[#1e2940] text-gray-300 hover:border-[#2e3a50]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {tab === 'seasons' && (
            <SeasonTable rows={player.seasons} title="Season statistics" hint="provider refreshes daily" />
          )}
          {tab === 'career' && <SeasonTable rows={player.career} title="Career by club" />}

          {tab === 'transfers' && (
            <div className="grid gap-4 md:grid-cols-[1.6fr_1fr]">
              <Card>
                <SectionTitle hint={`${player.transfers.length} moves`}>Transfer history</SectionTitle>
                {player.transfers.length ? (
                  <ol className="space-y-3">
                    {player.transfers.map((t, i) => (
                      <li key={`${t.season ?? i}-${t.from}-${t.to}`} className="flex items-start gap-3">
                        <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-[#00ff88] shrink-0" />
                        <div className="min-w-0 flex-1">
                          <div className="text-sm">
                            <span className="text-gray-400">{t.from}</span>
                            <span className="text-gray-600 mx-1.5">→</span>
                            <span className="font-semibold">{t.to}</span>
                          </div>
                          <div className="text-[11px] text-gray-500 flex flex-wrap gap-x-2">
                            {t.transferDate && <span>{formatDate(t.transferDate)}</span>}
                            {t.season && <span>· {t.season}</span>}
                            <span className="capitalize">· {t.type}</span>
                            {t.fee && <span className="text-gray-400">· {t.fee}</span>}
                          </div>
                        </div>
                        {t.marketValue && (
                          <span className="text-[11px] text-gray-500 shrink-0 tabular-nums">{t.marketValue}</span>
                        )}
                      </li>
                    ))}
                  </ol>
                ) : (
                  <p className="text-sm text-gray-500">No transfer history published for this player.</p>
                )}
              </Card>

              <div className="space-y-4">
                <Card>
                  <SectionTitle>Market value</SectionTitle>
                  <MarketValueSpark points={player.marketValue} />
                  {player.marketValue.length ? (
                    <div className="mt-2 text-sm">
                      {(() => {
                        const latest = player.marketValue[player.marketValue.length - 1];
                        return (
                          <>
                            <span className="text-xl font-bold">
                              {formatMoney(latest.value, latest.currency)}
                            </span>
                            {latest.recordedDate && (
                              <span className="text-[11px] text-gray-500 ml-2">as of {formatDate(latest.recordedDate)}</span>
                            )}
                          </>
                        );
                      })()}
                    </div>
                  ) : (
                    <p className="text-sm text-gray-500 mt-2">No market value recorded.</p>
                  )}
                </Card>

                <Card>
                  <SectionTitle hint={`${player.injuries.length} spells`}>Injuries</SectionTitle>
                  {player.injuries.length ? (
                    <ul className="space-y-2">
                      {player.injuries.slice(0, 5).map((inj, i) => (
                        <li key={`${inj.season ?? i}-${inj.reason ?? i}`} className="text-[11px]">
                          <div className="text-gray-300">{inj.reason ?? 'Unspecified'}</div>
                          <div className="text-gray-500">
                            {formatDate(inj.fromDate)}
                            {inj.toDate ? ` – ${formatDate(inj.toDate)}` : ''}
                            {inj.missedGames != null ? ` · ${inj.missedGames} games missed` : ''}
                          </div>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-sm text-gray-500">No injuries recorded.</p>
                  )}
                </Card>
              </div>
            </div>
          )}

          <p className="text-[11px] text-gray-600 pt-2">
            Player data from Highlightly. Career totals are summed from the season rows the provider publishes.
          </p>
        </main>
      ) : null}
    </div>
  );
}
