import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import type { AmericanFootballMatch, AmericanFootballStandingsRow } from '@shared/sports-core';
import { useAmericanFootballMatches, useAmericanFootballStandings } from '@/hooks/useAmericanFootball';
import SnapshotBadge from '@/components/SnapshotBadge';

/* ------------------------------ helpers ------------------------------ */

function isoDate(d: Date): string {
  return d.toLocaleDateString('en-CA');
}

function shiftDays(iso: string, delta: number): string {
  const d = new Date(`${iso}T12:00:00`);
  d.setDate(d.getDate() + delta);
  return isoDate(d);
}

function prettyDate(iso: string): string {
  const d = new Date(`${iso}T12:00:00`);
  return d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
}

const STATUS_STYLES: Record<AmericanFootballMatch['status'], { chip: string; label: string }> = {
  live: { chip: 'bg-red-500/15 text-red-400 border border-red-500/40', label: 'LIVE' },
  finished: { chip: 'bg-gray-500/15 text-gray-300 border border-gray-500/40', label: 'Final' },
  upcoming: { chip: 'bg-[#00ff88]/10 text-[#00ff88] border border-[#00ff88]/30', label: 'Upcoming' },
  postponed: { chip: 'bg-amber-500/10 text-amber-300 border border-amber-500/40', label: 'Postponed' },
  cancelled: { chip: 'bg-red-500/10 text-red-300 border border-red-500/30', label: 'Cancelled' },
  unknown: { chip: 'bg-gray-500/10 text-gray-400 border border-gray-500/30', label: 'TBC' },
};

/** The provider sends the state description, which is already human-readable. */
function statusLabel(match: AmericanFootballMatch): string {
  if (match.status === 'live') {
    if (match.state && !/^live$/i.test(match.state)) return match.state;
    return 'LIVE';
  }
  return STATUS_STYLES[match.status].label;
}

/**
 * Football clocks count down, so 412 seconds is "6:52 left" — not 6:52 elapsed.
 */
function clockLabel(match: AmericanFootballMatch): string | null {
  if (match.clock == null) return null;
  const total = Math.max(0, Math.round(match.clock));
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

const PERIOD_NAMES: Record<number, string> = { 1: 'Q1', 2: 'Q2', 3: 'Q3', 4: 'Q4', 5: 'OT', 6: '2OT' };

function TeamRow({
  name,
  abbreviation,
  logo,
  score,
  dim,
}: {
  name: string;
  abbreviation?: string;
  logo?: string;
  score: number;
  dim: boolean;
}) {
  return (
    <div className="flex items-center justify-between gap-3">
      <div className="flex items-center gap-2 min-w-0">
        {logo ? (
          <img src={logo} alt="" loading="lazy" className="w-6 h-6 object-contain shrink-0" />
        ) : (
          <span className="w-6 h-6 shrink-0 rounded bg-[#16203a] flex items-center justify-center text-[9px] font-bold text-gray-500">
            {abbreviation?.slice(0, 3)}
          </span>
        )}
        <span className={`truncate text-sm ${dim ? 'text-gray-400' : 'text-white font-semibold'}`}>{name}</span>
        {abbreviation && <span className="hidden sm:inline text-[10px] text-gray-600 shrink-0">{abbreviation}</span>}
      </div>
      <span className={`tabular-nums text-lg shrink-0 ${dim ? 'text-gray-400' : 'text-white font-black'}`}>{score}</span>
    </div>
  );
}

function MatchCard({ match }: { match: AmericanFootballMatch }) {
  const clock = clockLabel(match);
  const homeWon = match.status === 'finished' && match.homeScore > match.awayScore;
  const awayWon = match.status === 'finished' && match.awayScore > match.homeScore;
  const tied = match.status === 'finished' && match.homeScore === match.awayScore;

  return (
    <article className="bg-[#0f172e] border border-[#1e2940] rounded-xl p-4 hover:border-[#2e3a50] transition">
      <header className="flex items-center justify-between gap-2 mb-3">
        <p className="text-[11px] text-gray-500 truncate">
          {[match.league, match.round].filter(Boolean).join(' · ') || 'NFL'}
        </p>
        <span
          className={`shrink-0 text-[10px] font-bold uppercase tracking-wide px-2 py-0.5 rounded ${STATUS_STYLES[match.status].chip}`}
        >
          {statusLabel(match)}
        </span>
      </header>

      <div className="space-y-2">
        <TeamRow
          name={match.homeTeam}
          abbreviation={match.homeAbbreviation}
          logo={match.homeTeamLogo}
          score={match.homeScore}
          dim={awayWon}
        />
        <TeamRow
          name={match.awayTeam}
          abbreviation={match.awayAbbreviation}
          logo={match.awayTeamLogo}
          score={match.awayScore}
          dim={homeWon}
        />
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
                <td className="text-left pr-2 truncate max-w-[7rem] text-gray-300">
                  {match.homeAbbreviation || match.homeTeam}
                </td>
                {match.periods.map((p) => (
                  <td key={p.label} className="text-center">
                    {p.home}
                  </td>
                ))}
                <td className="text-center font-semibold text-white">{match.homeScore}</td>
              </tr>
              <tr>
                <td className="text-left pr-2 truncate max-w-[7rem] text-gray-300">
                  {match.awayAbbreviation || match.awayTeam}
                </td>
                {match.periods.map((p) => (
                  <td key={p.label} className="text-center">
                    {p.away}
                  </td>
                ))}
                <td className="text-center font-semibold text-white">{match.awayScore}</td>
              </tr>
            </tbody>
          </table>
        </div>
      )}

      <footer className="mt-3 flex items-center justify-between text-[11px] text-gray-500 gap-2">
        <span className="truncate">
          {match.status === 'live' && clock
            ? `${PERIOD_NAMES[match.period ?? 0] ?? 'In play'} · ${clock} left`
            : match.status === 'upcoming' && match.time
              ? match.time
              : match.report || match.date || ''}
          {tied && <span className="ml-1 text-amber-300">Tie</span>}
        </span>
        {match.venue && <span className="truncate text-gray-600 text-right">{match.venue}</span>}
      </footer>
    </article>
  );
}

function ResultsBadges({ results }: { results?: AmericanFootballStandingsRow['form'] }) {
  if (!results || results.length === 0) return <span className="text-gray-600">—</span>;
  const style = (r: string) =>
    r === 'W'
      ? 'bg-green-500/20 text-green-400 border border-green-500/40'
      : r === 'T'
        ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
        : 'bg-red-500/20 text-red-400 border border-red-500/40';
  return (
    <div className="flex items-center gap-1">
      {results.map((r, i) => (
        <span
          key={`${r}-${i}`}
          title={r === 'W' ? 'Win' : r === 'T' ? 'Tie' : 'Loss'}
          className={`w-4 h-4 rounded text-[9px] font-bold flex items-center justify-center ${style(r)}`}
        >
          {r}
        </span>
      ))}
    </div>
  );
}

function StandingsTable({ rows }: { rows: AmericanFootballStandingsRow[] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="text-[10px] uppercase tracking-wide text-gray-500 border-b border-[#1e2940]">
            <th className="text-left font-semibold py-2 pr-2 w-8">#</th>
            <th className="text-left font-semibold py-2 pr-2">Team</th>
            <th className="text-center font-semibold py-2 px-2">W</th>
            <th className="text-center font-semibold py-2 px-2">L</th>
            <th className="text-center font-semibold py-2 px-2">T</th>
            <th className="text-center font-semibold py-2 px-2">PCT</th>
            <th className="text-center font-semibold py-2 px-2 hidden sm:table-cell">PF</th>
            <th className="text-center font-semibold py-2 px-2 hidden sm:table-cell">PA</th>
            <th className="text-center font-semibold py-2 px-2 hidden md:table-cell">DIFF</th>
            <th className="text-center font-semibold py-2 pl-2 hidden lg:table-cell">STRK</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr
              key={row.team.id || row.team.name}
              className="border-b border-[#1e2940]/60 hover:bg-[#141d2f] transition"
            >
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
              <td className="py-2 px-2 text-center tabular-nums text-amber-300">{row.ties}</td>
              <td className="py-2 px-2 text-center tabular-nums text-white font-semibold">
                {row.played > 0 ? row.winPercentage.toFixed(1) : '—'}
              </td>
              <td className="py-2 px-2 text-center tabular-nums text-gray-300 hidden sm:table-cell">
                {row.pointsFor != null ? Math.round(row.pointsFor) : '—'}
              </td>
              <td className="py-2 px-2 text-center tabular-nums text-gray-400 hidden sm:table-cell">
                {row.pointsAgainst != null ? Math.round(row.pointsAgainst) : '—'}
              </td>
              <td
                className={`py-2 px-2 text-center tabular-nums hidden md:table-cell ${
                  (row.pointDifferential ?? 0) > 0
                    ? 'text-green-400'
                    : (row.pointDifferential ?? 0) < 0
                      ? 'text-red-400'
                      : 'text-gray-400'
                }`}
              >
                {row.pointDifferential != null
                  ? `${row.pointDifferential > 0 ? '+' : ''}${Math.round(row.pointDifferential)}`
                  : '—'}
              </td>
              <td className="py-2 pl-2 text-center text-[11px] text-gray-400 hidden lg:table-cell">
                {row.streak || '—'}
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

const selectClass =
  'bg-[#0f172e] border border-[#1e2940] rounded-lg px-3 py-2 text-sm text-gray-200 hover:border-[#2e3a50] focus:border-[#00ff88] focus:outline-none max-w-[16rem]';

/** NFL and college football — the provider covers both under one namespace. */
const LEAGUE_TYPES = [
  { value: 'NFL', label: 'NFL' },
  { value: 'NCAA', label: 'NCAA FBS' },
];

export default function AmericanFootball() {
  const today = useMemo(() => isoDate(new Date()), []);
  const [date, setDate] = useState(today);
  // Default to the NFL: the page is called NFL and college games would otherwise
  // bury pro fixtures on a Saturday.
  const [leagueType, setLeagueType] = useState('NFL');
  const [tab, setTab] = useState<'scores' | 'standings'>('scores');

  const matchesState = useAmericanFootballMatches({ date, leagueType });
  const standingsState = useAmericanFootballStandings(
    tab === 'standings' ? leagueType : null,
  );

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
              <h1 className="text-4xl font-black">NFL</h1>
              <p className="text-gray-400 text-sm mt-1">
                Live scores with quarter and overtime breakdowns, plus conference and division tables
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

          <select
            value={leagueType}
            onChange={(e) => setLeagueType(e.target.value)}
            className={selectClass}
            aria-label="League"
          >
            {LEAGUE_TYPES.map((l) => (
              <option key={l.value} value={l.value}>
                {l.label}
              </option>
            ))}
          </select>
        </div>

        <p className="text-[11px] text-gray-500 mb-4">
          {prettyDate(date)} · times shown in {matchesState.timezone || 'your timezone'}
          {source && source !== 'snapshot' && <span className="ml-2 text-gray-600">via {source}</span>}
          <SnapshotBadge source={source} info={snapshot} className="ml-2 align-middle" />
          {updatedAt && (
            <span className="ml-2 text-gray-600">updated {new Date(updatedAt).toLocaleTimeString()}</span>
          )}
        </p>

        {/* tabs */}
        <div className="flex items-center gap-1 mb-5 border-b border-[#1e2940]">
          {(['scores', 'standings'] as const).map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={`px-4 py-2 text-sm font-semibold border-b-2 -mb-px transition ${
                tab === key ? 'border-[#00ff88] text-white' : 'border-transparent text-gray-400 hover:text-gray-200'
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
                title={rateLimited ? 'NFL data is temporarily unavailable' : 'Could not load NFL scores'}
                detail={
                  rateLimited
                    ? 'The provider daily request quota is exhausted. Scoreboards and standings will return when the quota resets — the rest of the site is unaffected.'
                    : error
                }
              />
            )}

            {!loading && !error && matches.length === 0 && (
              <Notice
                title={`No ${leagueType === 'NFL' ? 'NFL' : 'college football'} games on ${prettyDate(date)}`}
                detail="The NFL plays mostly Sunday, Monday and Thursday. Pick another date to see results."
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
            {standingsState.loading && <div className="h-64 bg-[#0f172e] rounded-xl animate-pulse" />}

            {!standingsState.loading && standingsState.error && (
              <Notice
                title={standingsState.rateLimited ? 'Standings are temporarily unavailable' : 'Could not load standings'}
                detail={
                  standingsState.rateLimited
                    ? 'The provider daily request quota is exhausted. The table will load once the quota resets.'
                    : standingsState.error
                }
              />
            )}

            {!standingsState.loading && !standingsState.error && standingsState.groups.length === 0 && (
              <Notice
                title="No table published yet"
                detail="Standings appear once the season is under way."
              />
            )}

            {!standingsState.loading &&
              !standingsState.error &&
              standingsState.groups.map((group) => (
                <section key={group.name} className="bg-[#0f172e] border border-[#1e2940] rounded-xl p-4 mb-4">
                  <header className="flex items-center justify-between mb-2">
                    <h2 className="text-sm font-semibold text-gray-200">{group.name}</h2>
                    <span className="text-[11px] text-gray-500">{standingsState.season ?? ''}</span>
                  </header>
                  <StandingsTable rows={group.rows} />
                </section>
              ))}

            {!standingsState.loading && !standingsState.error && standingsState.groups.length > 0 && (
              <p className="text-[10px] text-gray-600">
                Ranked by win percentage, where a tie counts as half a win. PCT = (W + T/2) ÷ games played;
                PF/PA = points for and against; DIFF = point differential; STRK = current streak.
              </p>
            )}
          </>
        )}
      </main>
    </div>
  );
}
