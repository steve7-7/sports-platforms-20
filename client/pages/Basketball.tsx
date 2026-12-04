import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import type { BasketballMatch, BasketballResult, BasketballStandingsRow } from '@shared/sports-core';
import {
  useBasketballCountries,
  useBasketballLeagues,
  useBasketballMatches,
  useBasketballStandings,
} from '@/hooks/useBasketball';
import SnapshotBadge from '@/components/SnapshotBadge';
import { localIsoDate, watchLocalDay } from '@/lib/live-freshness';
import { BASKETBALL_LEAGUES } from '@shared/basketball-leagues';

/* ------------------------------ helpers ------------------------------ */

const isoDate = localIsoDate;

function shiftDays(iso: string, delta: number): string {
  const d = new Date(`${iso}T12:00:00`);
  d.setDate(d.getDate() + delta);
  return isoDate(d);
}

function prettyDate(iso: string): string {
  const d = new Date(`${iso}T12:00:00`);
  return d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
}

const STATUS_STYLES: Record<BasketballMatch['status'], { chip: string; label: string }> = {
  live: { chip: 'bg-red-500/15 text-red-400 border border-red-500/40', label: 'LIVE' },
  finished: { chip: 'bg-gray-500/15 text-gray-300 border border-gray-500/40', label: 'FT' },
  upcoming: { chip: 'bg-[#00ff88]/10 text-[#00ff88] border border-[#00ff88]/30', label: 'Upcoming' },
  postponed: { chip: 'bg-amber-500/10 text-amber-300 border border-amber-500/40', label: 'Postponed' },
  cancelled: { chip: 'bg-red-500/10 text-red-300 border border-red-500/30', label: 'Cancelled' },
  unknown: { chip: 'bg-gray-500/10 text-gray-400 border border-gray-500/30', label: 'TBC' },
};

function statusLabel(match: BasketballMatch): string {
  if (match.status === 'live') {
    if (match.state && !/^live$/i.test(match.state)) return match.state;
    return 'LIVE';
  }
  return STATUS_STYLES[match.status].label;
}

function clockLabel(match: BasketballMatch): string | null {
  if (match.clock == null) return null;
  const total = Math.max(0, Math.round(match.clock));
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

function TeamRow({
  name,
  logo,
  score,
  dim,
}: {
  name: string;
  logo?: string;
  score: number;
  dim: boolean;
}) {
  return (
    <div className="flex items-center justify-between gap-3">
      <div className="flex items-center gap-2 min-w-0">
        {logo ? (
          <img src={logo} alt="" loading="lazy" className="w-5 h-5 object-contain shrink-0" />
        ) : (
          <span className="w-5 h-5 shrink-0 rounded bg-[#16203a]" />
        )}
        <span className={`truncate text-sm ${dim ? 'text-gray-400' : 'text-white font-semibold'}`}>{name}</span>
      </div>
      <span className={`tabular-nums text-lg shrink-0 ${dim ? 'text-gray-400' : 'text-white font-black'}`}>{score}</span>
    </div>
  );
}

function MatchCard({ match }: { match: BasketballMatch }) {
  const live = match.status === 'live';
  const clock = clockLabel(match);
  const homeWon = match.status === 'finished' && match.homeScore > match.awayScore;
  const awayWon = match.status === 'finished' && match.awayScore > match.homeScore;

  return (
    <Link
      to={`/basketball/match/${encodeURIComponent(match.id)}`}
      className="block bg-[#0f172e] border border-[#1e2940] rounded-xl p-4 hover:border-[#2e3a50] transition"
    >
      <header className="flex items-center justify-between gap-2 mb-3">
        <p className="text-[11px] text-gray-500 truncate">
          {[match.country, match.league].filter(Boolean).join(' · ') || 'Basketball'}
        </p>
        <span className={`shrink-0 text-[10px] font-bold uppercase tracking-wide px-2 py-0.5 rounded ${STATUS_STYLES[match.status].chip}`}>
          {statusLabel(match)}
        </span>
      </header>

      <div className="space-y-1.5">
        <TeamRow name={match.homeTeam} logo={match.homeTeamLogo} score={match.homeScore} dim={awayWon} />
        <TeamRow name={match.awayTeam} logo={match.awayTeamLogo} score={match.awayScore} dim={homeWon} />
      </div>

      {match.periods.length > 0 && (
        <div className="mt-3 pt-3 border-t border-[#1e2940] overflow-x-auto">
          <table className="w-full text-[10px] tabular-nums text-gray-400">
            <thead>
              <tr>
                <th className="text-left font-normal text-gray-500 pb-1">Team</th>
                {match.periods.map((p) => (
                  <th key={p.label} className="text-center font-normal text-gray-500 pb-1 w-8">
                    {p.label}
                  </th>
                ))}
                <th className="text-center font-semibold text-gray-300 pb-1 w-10">T</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td className="text-left pr-2 truncate max-w-[7rem] text-gray-300">{match.homeTeam}</td>
                {match.periods.map((p) => (
                  <td key={p.label} className="text-center">{p.home}</td>
                ))}
                <td className="text-center font-semibold text-white">{match.homeScore}</td>
              </tr>
              <tr>
                <td className="text-left pr-2 truncate max-w-[7rem] text-gray-300">{match.awayTeam}</td>
                {match.periods.map((p) => (
                  <td key={p.label} className="text-center">{p.away}</td>
                ))}
                <td className="text-center font-semibold text-white">{match.awayScore}</td>
              </tr>
            </tbody>
          </table>
        </div>
      )}

      <footer className="mt-3 flex items-center justify-between text-[11px] text-gray-500">
        <span>
          {match.status === 'upcoming' && match.time ? match.time : match.status === 'live' && clock ? `${clock} left` : match.date || ''}
          {match.overtime && <span className="ml-1 text-amber-300">OT</span>}
        </span>
        {match.stage && <span className="truncate ml-2">{match.stage}</span>}
      </footer>
    </Link>
  );
}

function ResultsBadges({ results }: { results?: BasketballResult[] }) {
  if (!results || results.length === 0) return <span className="text-gray-600">—</span>;
  return (
    <div className="flex items-center gap-1">
      {results.map((r, i) => (
        <span
          key={`${r}-${i}`}
          title={r === 'W' ? 'Win' : 'Loss'}
          className={`w-4 h-4 rounded text-[9px] font-bold flex items-center justify-center ${
            r === 'W'
              ? 'bg-green-500/20 text-green-400 border border-green-500/40'
              : 'bg-red-500/20 text-red-400 border border-red-500/40'
          }`}
        >
          {r}
        </span>
      ))}
    </div>
  );
}

function StandingsTable({ rows }: { rows: BasketballStandingsRow[] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="text-[10px] uppercase tracking-wide text-gray-500 border-b border-[#1e2940]">
            <th className="text-left font-semibold py-2 pr-2 w-8">#</th>
            <th className="text-left font-semibold py-2 pr-2">Team</th>
            <th className="text-center font-semibold py-2 px-2">W</th>
            <th className="text-center font-semibold py-2 px-2">L</th>
            <th className="text-center font-semibold py-2 px-2">PCT</th>
            <th className="text-center font-semibold py-2 px-2 hidden sm:table-cell">PPG</th>
            <th className="text-center font-semibold py-2 px-2 hidden sm:table-cell">OPP</th>
            <th className="text-center font-semibold py-2 px-2 hidden md:table-cell">DIFF</th>
            <th className="text-center font-semibold py-2 pl-2 hidden lg:table-cell">L5</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.team.id || row.team.name} className="border-b border-[#1e2940]/60 hover:bg-[#141d2f] transition">
              <td className="py-2 pr-2 text-gray-500 tabular-nums">{row.rank}</td>
              <td className="py-2 pr-2">
                <div className="flex items-center gap-2 min-w-0">
                  {row.team.logo ? (
                    <img src={row.team.logo} alt="" loading="lazy" className="w-5 h-5 object-contain shrink-0" />
                  ) : (
                    <span className="w-5 h-5 shrink-0 rounded bg-[#16203a]" />
                  )}
                  <span className="truncate text-gray-200">{row.team.name}</span>
                </div>
              </td>
              <td className="py-2 px-2 text-center tabular-nums text-green-400 font-semibold">{row.wins}</td>
              <td className="py-2 px-2 text-center tabular-nums text-red-400">{row.losses}</td>
              <td className="py-2 px-2 text-center tabular-nums text-white font-semibold">
                {row.played > 0 ? row.winPercentage.toFixed(1) : '—'}
              </td>
              <td className="py-2 px-2 text-center tabular-nums text-gray-300 hidden sm:table-cell">
                {row.pointsPerGame != null ? row.pointsPerGame.toFixed(1) : '—'}
              </td>
              <td className="py-2 px-2 text-center tabular-nums text-gray-400 hidden sm:table-cell">
                {row.pointsAllowedPerGame != null ? row.pointsAllowedPerGame.toFixed(1) : '—'}
              </td>
              <td
                className={`py-2 px-2 text-center tabular-nums hidden md:table-cell ${
                  row.pointDifferential > 0 ? 'text-green-400' : row.pointDifferential < 0 ? 'text-red-400' : 'text-gray-400'
                }`}
              >
                {row.played > 0 ? `${row.pointDifferential > 0 ? '+' : ''}${row.pointDifferential.toFixed(1)}` : '—'}
              </td>
              <td className="py-2 pl-2 hidden lg:table-cell">
                <div className="flex justify-center">
                  <ResultsBadges results={row.form} />
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Notice({ title, detail }: { title: string; detail?: string }) {
  return (
    <div className="bg-[#0f172e] border border-[#1e2940] rounded-xl p-5">
      <p className="text-sm text-gray-200 font-semibold">{title}</p>
      {detail && <p className="text-[12px] text-gray-500 mt-1">{detail}</p>}
    </div>
  );
}

/* -------------------------------- page -------------------------------- */

const selectClass =
  'bg-[#0f172e] border border-[#1e2940] rounded-lg px-3 py-2 text-sm text-gray-200 hover:border-[#2e3a50] focus:border-[#00ff88] focus:outline-none max-w-[16rem]';

export default function Basketball() {
  // A tab left open past midnight was pinned to the previous day; roll it over
  // so "today" keeps meaning today and a finished game stops looking live.
  const [today, setToday] = useState(() => isoDate(new Date()));
  const [date, setDate] = useState(today);

  useEffect(() => {
    return watchLocalDay((nextToday) => {
      // Only follow the new day if the viewer was on the old "today"; someone
      // browsing a past date should keep looking at it.
      setDate((current) => (current === today ? nextToday : current));
      setToday(nextToday);
    });
  }, [today]);
  const [country, setCountry] = useState('');
  const [leagueId, setLeagueId] = useState('');
  const [season, setSeason] = useState<number | null>(null);
  const [tab, setTab] = useState<'scores' | 'standings'>('scores');

  const { countries } = useBasketballCountries();
  const { leagues } = useBasketballLeagues({ country: country || undefined, limit: 100 });

  const selectedLeague = useMemo(
    () => leagues.find((l) => l.id === leagueId) ?? null,
    [leagues, leagueId],
  );

  const activeSeason = season ?? selectedLeague?.season ?? null;

  const matchesState = useBasketballMatches({
    date,
    leagueId: leagueId || undefined,
    season: activeSeason ? String(activeSeason) : undefined,
  });

  const standingsState = useBasketballStandings(
    tab === 'standings' && leagueId ? leagueId : null,
    tab === 'standings' ? activeSeason : null,
  );

  const onCountryChange = (value: string) => {
    setCountry(value);
    setLeagueId('');
    setSeason(null);
  };

  const onLeagueChange = (value: string) => {
    setLeagueId(value);
    setSeason(null);
  };

  const { matches, liveCount, loading, error, rateLimited, source, snapshot, updatedAt } = matchesState;

  return (
    <div className="min-h-screen bg-[#0a1128] text-white">
      <header className="bg-[#0f172e] border-b border-[#1e2940] py-6">
        <div className="max-w-5xl mx-auto px-4">
          <Link to="/" className="text-[11px] text-gray-400 hover:text-[#00ff88] transition">
            ← Back to football
          </Link>
          <div className="flex flex-wrap items-end justify-between gap-3 mt-2">
            <div>
              <h1 className="text-4xl font-black">Basketball</h1>
              <p className="text-gray-400 text-sm mt-1">
                Live basketball scores with quarter breakdowns, plus league tables ranked by
                win percentage — NBA, EuroLeague, Liga ACB and leagues worldwide
              </p>
            </div>
            {liveCount > 0 && (
              <span className="text-[11px] font-bold uppercase px-2.5 py-1 rounded bg-red-500/15 text-red-400 border border-red-500/40">
                {liveCount} live
              </span>
            )}
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 py-6">
        {/* pickers */}
        <div className="flex flex-wrap items-center gap-2 mb-4">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setDate((d) => shiftDays(d, -1))}
              className="px-2.5 py-2 rounded-lg bg-[#0f172e] border border-[#1e2940] text-gray-300 hover:border-[#2e3a50] transition"
              aria-label="Previous day"
            >
              ‹
            </button>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value || today)}
              className={selectClass}
              aria-label="Match date"
            />
            <button
              type="button"
              onClick={() => setDate((d) => shiftDays(d, 1))}
              className="px-2.5 py-2 rounded-lg bg-[#0f172e] border border-[#1e2940] text-gray-300 hover:border-[#2e3a50] transition"
              aria-label="Next day"
            >
              ›
            </button>
            {date !== today && (
              <button
                type="button"
                onClick={() => setDate(today)}
                className="px-3 py-2 rounded-lg bg-[#00ff88]/10 border border-[#00ff88]/30 text-[#00ff88] text-sm hover:bg-[#00ff88]/20 transition"
              >
                Today
              </button>
            )}
          </div>

          <select value={country} onChange={(e) => onCountryChange(e.target.value)} className={selectClass} aria-label="Country">
            <option value="">All countries</option>
            {countries.map((c) => (
              <option key={c.code} value={c.code}>
                {c.name}
              </option>
            ))}
          </select>

          <select value={leagueId} onChange={(e) => onLeagueChange(e.target.value)} className={selectClass} aria-label="League">
            <option value="">All leagues</option>
            {leagues.map((l) => (
              <option key={l.id} value={l.id}>
                {l.name}
              </option>
            ))}
          </select>

          {selectedLeague && selectedLeague.seasons.length > 1 && (
            <select
              value={String(activeSeason ?? '')}
              onChange={(e) => setSeason(Number(e.target.value))}
              className={selectClass}
              aria-label="Season"
            >
              {selectedLeague.seasons.map((s) => (
                <option key={s} value={String(s)}>
                  {s}
                </option>
              ))}
            </select>
          )}
        </div>

        <p className="text-[11px] text-gray-500 mb-4">
          {prettyDate(date)} · times shown in {matchesState.timezone || 'your timezone'}
          {source && source !== 'snapshot' && <span className="ml-2 text-gray-600">via {source}</span>}
          <SnapshotBadge source={source} info={snapshot} className="ml-2 align-middle" />
          {updatedAt && <span className="ml-2 text-gray-600">updated {new Date(updatedAt).toLocaleTimeString()}</span>}
        </p>

        {/* tabs */}
        <div className="flex items-center gap-1 mb-5 border-b border-[#1e2940]">
          {(['scores', 'standings'] as const).map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={`px-4 py-2 text-sm font-semibold border-b-2 -mb-px transition ${
                tab === key
                  ? 'border-[#00ff88] text-white'
                  : 'border-transparent text-gray-400 hover:text-gray-200'
              }`}
            >
              {key === 'scores' ? 'Scores' : 'Standings'}
            </button>
          ))}
        </div>

        {tab === 'scores' && (
          <>
            {loading && (
              <div className="grid gap-3 sm:grid-cols-2">
                {Array.from({ length: 6 }).map((_, i) => (
                  <div key={i} className="h-36 bg-[#0f172e] rounded-xl animate-pulse" />
                ))}
              </div>
            )}

            {!loading && error && (
              <Notice
                title={rateLimited ? 'Basketball data is temporarily unavailable' : 'Could not load basketball scores'}
                detail={
                  rateLimited
                    ? 'The provider daily request quota is exhausted. Scoreboards and standings will return when the quota resets — the rest of the site is unaffected.'
                    : error
                }
              />
            )}

            {!loading && !error && matches.length === 0 && (
              <Notice
                title={`No basketball games on ${prettyDate(date)}`}
                detail={
                  country || leagueId
                    ? 'Nothing scheduled for this competition on that date. Try all leagues, or another day.'
                    : 'Rest day or off-season. Pick another date to see results.'
                }
              />
            )}

            {!loading && !error && matches.length > 0 && (
              <div className="grid gap-3 sm:grid-cols-2">
                {matches.map((match) => (
                  <MatchCard key={match.id} match={match} />
                ))}
              </div>
            )}
          </>
        )}

        {tab === 'standings' && (
          <>
            {!leagueId && (
              <Notice
                title="Pick a league to see its table"
                detail="Standings are only published per competition and season — choose one above."
              />
            )}

            {leagueId && !activeSeason && (
              <Notice
                title="No season available for this league"
                detail="The provider has no season for this competition yet."
              />
            )}

            {leagueId && activeSeason && standingsState.loading && (
              <div className="h-64 bg-[#0f172e] rounded-xl animate-pulse" />
            )}

            {leagueId && activeSeason && !standingsState.loading && standingsState.error && (
              <Notice
                title={standingsState.rateLimited ? 'Standings are temporarily unavailable' : 'Could not load standings'}
                detail={
                  standingsState.rateLimited
                    ? 'The provider daily request quota is exhausted. The table will load once the quota resets.'
                    : standingsState.error
                }
              />
            )}

            {leagueId &&
              activeSeason &&
              !standingsState.loading &&
              !standingsState.error &&
              standingsState.groups.length === 0 && (
                <Notice title="No table published yet" detail="Standings appear once the season is under way." />
              )}

            {leagueId &&
              activeSeason &&
              !standingsState.loading &&
              !standingsState.error &&
              standingsState.groups.map((group) => (
                <section key={group.name} className="bg-[#0f172e] border border-[#1e2940] rounded-xl p-4 mb-4">
                  <header className="flex items-center justify-between mb-2">
                    <h2 className="text-sm font-semibold text-gray-200">
                      {group.name}
                      {standingsState.leagueName && group.name.trim() === '' && ` · ${standingsState.leagueName}`}
                    </h2>
                    <span className="text-[11px] text-gray-500">{standingsState.season ?? activeSeason}</span>
                  </header>
                  <StandingsTable rows={group.rows} />
                  <p className="text-[10px] text-gray-600 mt-2">
                    Ranked by win percentage. PCT = wins ÷ games; PPG/OPP = points for and against per game; DIFF = average margin.
                  </p>
                </section>
              ))}
          </>
        )}
      </main>

      {/*
        Every league the page covers, stated in visible text.
        The head tags and structured data list these too; repeating them here
        means the words a crawler reads are words a visitor can actually see.
        Leagues the provider returns are clickable, because those we can
        actually filter to.
      */}
      <footer className="max-w-5xl mx-auto px-4 pb-10">
        <section className="border-t border-[#1e2940] pt-6">
          <h2 className="text-sm font-semibold text-gray-200 mb-3">Basketball leagues covered</h2>
          <ul className="grid gap-x-6 gap-y-1.5 sm:grid-cols-2 lg:grid-cols-3 text-[12px] text-gray-400">
            {BASKETBALL_LEAGUES.map((l) => {
              const live = leagues.find((x) => x.id === l.providerId);
              return (
                <li key={l.id}>
                  {live ? (
                    <button
                      type="button"
                      onClick={() => onLeagueChange(live.id)}
                      className={`text-left transition hover:text-[#00ff88] ${
                        leagueId === live.id ? 'text-[#00ff88]' : ''
                      }`}
                    >
                      {l.name}
                      <span className="text-gray-600"> · {l.country}</span>
                    </button>
                  ) : (
                    <span>
                      {l.name}
                      <span className="text-gray-600"> · {l.country}</span>
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
          <p className="text-[10px] text-gray-600 mt-4">
            Leagues shown in the picker above are live on this page right now; the rest are listed
            for reference and will become filterable as the data provider's coverage expands.
            Scores refresh about once a minute.
          </p>
        </section>
      </footer>
    </div>
  );
}
