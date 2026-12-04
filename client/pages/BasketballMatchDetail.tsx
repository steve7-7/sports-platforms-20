import { Link, useParams } from 'react-router-dom';
import type {
  BasketballFormGame,
  BasketballFormResponse,
  BasketballHeadToHeadResponse,
  BasketballPrediction,
  BasketballStat,
  BasketballTeamStats,
} from '@shared/sports-core';
import { useBasketballForm, useBasketballHeadToHead, useBasketballMatchDetail } from '@/hooks/useBasketball';
import SnapshotBadge from '@/components/SnapshotBadge';

/* ------------------------------ helpers ------------------------------ */

const STATUS_STYLES: Record<string, string> = {
  live: 'bg-red-500/15 text-red-400 border border-red-500/40',
  finished: 'bg-gray-500/15 text-gray-300 border border-gray-500/40',
  upcoming: 'bg-[#00ff88]/10 text-[#00ff88] border border-[#00ff88]/30',
  postponed: 'bg-amber-500/10 text-amber-300 border border-amber-500/40',
  cancelled: 'bg-red-500/10 text-red-300 border border-red-500/30',
  unknown: 'bg-gray-500/10 text-gray-400 border border-gray-500/30',
};

function clockLabel(clock: number | undefined): string | null {
  if (clock == null) return null;
  const total = Math.max(0, Math.round(clock));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

function kickoffLabel(kickoff: string | undefined): string {
  if (!kickoff) return '';
  const date = new Date(kickoff);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString(undefined, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/**
 * Prediction percentages arrive as strings ("30.22%"). Parsing them keeps the
 * bar widths honest, and a missing value collapses rather than guessing.
 */
function pct(value: string | undefined): number | null {
  if (!value) return null;
  const n = Number.parseFloat(value.replace('%', ''));
  return Number.isFinite(n) ? n : null;
}

/* ------------------------------ pieces ------------------------------ */

function Section({ title, subtitle, children }: { title: string; subtitle?: string; children: React.ReactNode }) {
  return (
    <section className="bg-[#0f172e] border border-[#1e2940] rounded-xl p-4 mb-4">
      <header className="mb-3">
        <h2 className="text-sm font-semibold text-gray-200">{title}</h2>
        {subtitle && <p className="text-[11px] text-gray-500 mt-0.5">{subtitle}</p>}
      </header>
      {children}
    </section>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="text-[12px] text-gray-500">{children}</p>;
}

function Notice({ title, detail }: { title: string; detail?: string }) {
  return (
    <div className="bg-[#0f172e] border border-[#1e2940] rounded-xl p-5">
      <p className="text-sm text-gray-200 font-semibold">{title}</p>
      {detail && <p className="text-[12px] text-gray-500 mt-1">{detail}</p>}
    </div>
  );
}

function FormStrip({ form }: { form: BasketballFormResponse }) {
  if (form.games.length === 0) {
    return <Empty>No finished games on record for this team.</Empty>;
  }

  return (
    <div>
      <div className="flex items-center gap-3 mb-2">
        <span className="text-[11px] text-gray-500">Last {form.games.length}</span>
        <span className="text-[11px] text-gray-300">
          <span className="text-green-400 font-semibold">{form.record.wins}W</span>
          {' – '}
          <span className="text-red-400 font-semibold">{form.record.losses}L</span>
        </span>
      </div>

      <div className="space-y-1.5">
        {[...form.games].reverse().map((game) => (
          <div key={game.match.id} className="flex items-center gap-2 text-[12px]">
            <span
              className={`w-5 h-5 shrink-0 rounded text-[10px] font-bold flex items-center justify-center ${
                game.result === 'W'
                  ? 'bg-green-500/20 text-green-400 border border-green-500/40'
                  : 'bg-red-500/20 text-red-400 border border-red-500/40'
              }`}
            >
              {game.result}
            </span>
            <span className="text-gray-500 w-9 shrink-0">{game.match.date ?? ''}</span>
            <span className="text-gray-600 w-4 shrink-0">{game.home ? 'H' : 'A'}</span>
            <span className="text-gray-300 truncate flex-1">{game.opponent}</span>
            <span className="tabular-nums text-gray-400 shrink-0">
              {game.teamScore}–{game.opponentScore}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

function HeadToHead({ head }: { head: BasketballHeadToHeadResponse }) {
  if (head.games.length === 0) {
    return <Empty>These two teams have not met before in the provider's records.</Empty>;
  }

  return (
    <div>
      <div className="flex items-center justify-between text-[12px] mb-2">
        <span className="text-gray-300 truncate">{head.teams.one}</span>
        <span className="text-gray-500 tabular-nums shrink-0 mx-2">
          {head.summary.one} – {head.summary.two}
        </span>
        <span className="text-gray-300 truncate text-right">{head.teams.two}</span>
      </div>

      <div className="space-y-1.5">
        {[...head.games].reverse().map((game) => (
          <div key={game.match.id} className="flex items-center gap-2 text-[12px]">
            <span
              className={`w-5 h-5 shrink-0 rounded text-[10px] font-bold flex items-center justify-center ${
                game.result === 'W'
                  ? 'bg-green-500/20 text-green-400 border border-green-500/40'
                  : 'bg-red-500/20 text-red-400 border border-red-500/40'
              }`}
            >
              {game.result}
            </span>
            <span className="text-gray-500 w-9 shrink-0">{game.match.date ?? ''}</span>
            <span className="text-gray-600 w-4 shrink-0">{game.home ? 'H' : 'A'}</span>
            <span className="text-gray-300 truncate flex-1">
              {game.match.homeTeam} v {game.match.awayTeam}
            </span>
            <span className="tabular-nums text-gray-400 shrink-0">
              {game.match.homeScore}–{game.match.awayScore}
            </span>
          </div>
        ))}
      </div>
      <p className="text-[10px] text-gray-600 mt-2">
        W/L shown from {head.teams.one}&apos;s point of view. H/A is where they played.
      </p>
    </div>
  );
}

function StatTable({ teams }: { teams: BasketballTeamStats[] }) {
  // The provider sends metrics per team, not always in the same order, so the
  // row list is the union and a missing metric stays blank rather than zero.
  const labels: string[] = [];
  for (const team of teams) {
    for (const stat of team.stats) {
      if (!labels.includes(stat.label)) labels.push(stat.label);
    }
  }

  if (labels.length === 0) {
    return <Empty>No box score has been published for this game yet.</Empty>;
  }

  const valueFor = (team: BasketballTeamStats, label: string): BasketballStat | undefined =>
    team.stats.find((s) => s.label === label);

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-[12px]">
        <thead>
          <tr className="text-gray-500 border-b border-[#1e2940]">
            <th className="text-left font-normal py-1.5 pr-2">{teams[0]?.team.name}</th>
            {labels.map((label) => (
              <th key={label} className="text-center font-normal py-1.5 px-2 whitespace-nowrap">
                {label}
              </th>
            ))}
            <th className="text-right font-normal py-1.5 pl-2">{teams[1]?.team.name}</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td className="py-1.5 pr-2 text-gray-300 truncate max-w-[9rem]">Home</td>
            {labels.map((label) => (
              <td key={label} className="text-center py-1.5 px-2 tabular-nums text-gray-200">
                {valueFor(teams[0], label)?.value ?? '—'}
              </td>
            ))}
            <td className="py-1.5 pl-2 text-right text-gray-500">Away</td>
          </tr>
          <tr>
            <td className="py-1.5 pr-2 text-gray-300 truncate max-w-[9rem]">Away</td>
            {labels.map((label) => (
              <td key={label} className="text-center py-1.5 px-2 tabular-nums text-gray-200">
                {valueFor(teams[1], label)?.value ?? '—'}
              </td>
            ))}
            <td className="py-1.5 pl-2 text-right text-gray-500">Home</td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}

function Predictions({ predictions, home, away }: { predictions: BasketballPrediction[]; home: string; away: string }) {
  if (predictions.length === 0) {
    return <Empty>No win probabilities have been published for this game.</Empty>;
  }

  return (
    <div className="space-y-3">
      {predictions.map((prediction, i) => {
        const homePct = pct(prediction.home);
        const awayPct = pct(prediction.away);
        const hasBars = homePct != null && awayPct != null;

        return (
          <div key={`${prediction.kind}-${i}`}>
            <div className="flex items-center justify-between text-[11px] text-gray-500 mb-1">
              <span className="uppercase tracking-wide font-semibold text-gray-400">{prediction.kind}</span>
              {prediction.modelType && <span>{prediction.modelType}</span>}
            </div>

            {hasBars && (
              <>
                <div className="flex items-center justify-between text-[11px] text-gray-300 mb-1">
                  <span className="truncate">{home}</span>
                  <span className="tabular-nums shrink-0 mx-2">
                    {prediction.home} · {prediction.away}
                  </span>
                  <span className="truncate text-right">{away}</span>
                </div>
                <div className="flex h-1.5 rounded overflow-hidden bg-[#141d2f]">
                  <div className="bg-[#00ff88]" style={{ width: `${Math.max(0, Math.min(100, homePct))}%` }} />
                  <div className="bg-[#2e3a50] flex-1" />
                  <div className="bg-red-500" style={{ width: `${Math.max(0, Math.min(100, awayPct))}%` }} />
                </div>
              </>
            )}

            {!hasBars && (
              <p className="text-[11px] text-gray-400">
                {prediction.home ?? '—'} · {prediction.away ?? '—'}
              </p>
            )}

            {prediction.description && (
              <p className="text-[11px] text-gray-500 mt-1.5 leading-relaxed">{prediction.description}</p>
            )}
          </div>
        );
      })}
    </div>
  );
}

/* -------------------------------- page -------------------------------- */

export default function BasketballMatchDetail() {
  const { matchId } = useParams<{ matchId: string }>();
  const { detail, loading, error, rateLimited, source, snapshot } = useBasketballMatchDetail(matchId);

  const match = detail?.match;
  const { form: homeForm } = useBasketballForm(match?.homeTeamId);
  const { form: awayForm } = useBasketballForm(match?.awayTeamId);
  const { head } = useBasketballHeadToHead(match?.homeTeamId, match?.awayTeamId);

  const clock = clockLabel(match?.clock);
  const live = match?.status === 'live';
  const homeLeads = match ? match.homeScore > match.awayScore : false;
  const awayLeads = match ? match.awayScore > match.homeScore : false;

  return (
    <div className="min-h-screen bg-[#0a1128] text-white">
      <header className="bg-[#0f172e] border-b border-[#1e2940] py-6">
        <div className="max-w-4xl mx-auto px-4">
          <Link to="/basketball" className="text-[11px] text-gray-400 hover:text-[#00ff88] transition">
            ← Back to basketball
          </Link>

          {match && (
            <>
              <p className="text-[11px] text-gray-500 mt-2 truncate">
                {[match.country, match.league, match.stage].filter(Boolean).join(' · ')}
              </p>
              <h1 className="text-2xl sm:text-3xl font-black mt-1">
                {match.homeTeam} <span className="text-gray-600 font-normal">v</span> {match.awayTeam}
              </h1>
              <div className="flex flex-wrap items-center gap-2 mt-2 text-[11px]">
                <span className={`px-2 py-0.5 rounded font-bold uppercase tracking-wide ${STATUS_STYLES[match.status]}`}>
                  {live ? match.state : match.status}
                </span>
                {live && clock && <span className="text-gray-400 tabular-nums">{clock} left</span>}
                {match.overtime && <span className="text-amber-300">Overtime</span>}
                <span className="text-gray-500">{kickoffLabel(match.kickoff)}</span>
                {source && source !== 'snapshot' && <span className="text-gray-600">via {source}</span>}
                <SnapshotBadge source={source} info={snapshot} />
              </div>
            </>
          )}
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-4 py-6">
        {loading && (
          <div className="space-y-3">
            <div className="h-40 bg-[#0f172e] rounded-xl animate-pulse" />
            <div className="h-32 bg-[#0f172e] rounded-xl animate-pulse" />
          </div>
        )}

        {!loading && error && (
          <Notice
            title={rateLimited ? 'Match detail is temporarily unavailable' : 'Could not load this game'}
            detail={
              rateLimited
                ? 'The provider daily request quota is exhausted. The game will load once the quota resets.'
                : error
            }
          />
        )}

        {!loading && !error && detail && match && (
          <>
            {/* scoreboard */}
            <section className="bg-[#0f172e] border border-[#1e2940] rounded-xl p-5 mb-4">
              <div className="flex items-center justify-between gap-4">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    {match.homeTeamLogo && (
                      <img src={match.homeTeamLogo} alt="" className="w-7 h-7 object-contain shrink-0" />
                    )}
                    <p className={`truncate ${homeLeads ? 'font-black' : 'font-semibold text-gray-300'}`}>
                      {match.homeTeam}
                    </p>
                  </div>
                </div>
                <div className="tabular-nums text-3xl font-black shrink-0">
                  <span className={homeLeads ? 'text-white' : 'text-gray-400'}>{match.homeScore}</span>
                  <span className="text-gray-600 mx-2">–</span>
                  <span className={awayLeads ? 'text-white' : 'text-gray-400'}>{match.awayScore}</span>
                </div>
                <div className="flex-1 min-w-0 text-right">
                  <div className="flex items-center gap-2 justify-end">
                    <p className={`truncate ${awayLeads ? 'font-black' : 'font-semibold text-gray-300'}`}>
                      {match.awayTeam}
                    </p>
                    {match.awayTeamLogo && (
                      <img src={match.awayTeamLogo} alt="" className="w-7 h-7 object-contain shrink-0" />
                    )}
                  </div>
                </div>
              </div>

              {match.periods.length > 0 && (
                <div className="mt-4 pt-4 border-t border-[#1e2940] overflow-x-auto">
                  <table className="w-full text-[11px] tabular-nums">
                    <thead>
                      <tr className="text-gray-500">
                        <th className="text-left font-normal pb-1">Team</th>
                        {match.periods.map((p) => (
                          <th key={p.label} className="text-center font-normal pb-1 w-10">
                            {p.label}
                          </th>
                        ))}
                        <th className="text-center font-semibold text-gray-300 pb-1 w-12">T</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <td className="text-left pr-2 text-gray-300 truncate max-w-[8rem]">{match.homeTeam}</td>
                        {match.periods.map((p) => (
                          <td key={p.label} className="text-center text-gray-400">
                            {p.home}
                          </td>
                        ))}
                        <td className="text-center font-semibold text-white">{match.homeScore}</td>
                      </tr>
                      <tr>
                        <td className="text-left pr-2 text-gray-300 truncate max-w-[8rem]">{match.awayTeam}</td>
                        {match.periods.map((p) => (
                          <td key={p.label} className="text-center text-gray-400">
                            {p.away}
                          </td>
                        ))}
                        <td className="text-center font-semibold text-white">{match.awayScore}</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            {/* venue + forecast */}
            {(detail.extras.venue || detail.extras.forecast) && (
              <Section title="Venue">
                <div className="flex flex-wrap gap-x-6 gap-y-1 text-[12px]">
                  {detail.extras.venue?.name && (
                    <span className="text-gray-200">{detail.extras.venue.name}</span>
                  )}
                  {detail.extras.venue?.city && <span className="text-gray-500">{detail.extras.venue.city}</span>}
                  {detail.extras.venue?.country && (
                    <span className="text-gray-500">{detail.extras.venue.country}</span>
                  )}
                  {detail.extras.venue?.capacity != null && (
                    <span className="text-gray-500">
                      Capacity {detail.extras.venue.capacity.toLocaleString()}
                    </span>
                  )}
                  {detail.extras.forecast?.temperature && (
                    <span className="text-gray-500">
                      {detail.extras.forecast.temperature}
                      {detail.extras.forecast.status ? ` · ${detail.extras.forecast.status}` : ''}
                    </span>
                  )}
                </div>
              </Section>
            )}

            <Section
              title="Win probabilities"
              subtitle="Published by the provider, not by this site. Percentages are shown as sent."
            >
              <Predictions
                predictions={detail.extras.predictions}
                home={match.homeTeam}
                away={match.awayTeam}
              />
            </Section>

            <Section title="Box score" subtitle="Points, rebounds, assists and shooting as published per team.">
              <StatTable teams={detail.statistics} />
            </Section>

            <div className="grid gap-4 md:grid-cols-2">
              <div className="bg-[#0f172e] border border-[#1e2940] rounded-xl p-4">
                <h2 className="text-sm font-semibold text-gray-200 mb-3 truncate">
                  {match.homeTeam} — recent form
                </h2>
                {match.homeTeamId ? (
                  homeForm ? (
                    <FormStrip form={homeForm} />
                  ) : (
                    <Empty>Form is unavailable right now.</Empty>
                  )
                ) : (
                  <Empty>This team has no provider id, so form cannot be looked up.</Empty>
                )}
              </div>

              <div className="bg-[#0f172e] border border-[#1e2940] rounded-xl p-4">
                <h2 className="text-sm font-semibold text-gray-200 mb-3 truncate">
                  {match.awayTeam} — recent form
                </h2>
                {match.awayTeamId ? (
                  awayForm ? (
                    <FormStrip form={awayForm} />
                  ) : (
                    <Empty>Form is unavailable right now.</Empty>
                  )
                ) : (
                  <Empty>This team has no provider id, so form cannot be looked up.</Empty>
                )}
              </div>
            </div>

            <div className="mt-4">
              <Section title="Head to head" subtitle="The last ten meetings between these two teams.">
                {head ? <HeadToHead head={head} /> : <Empty>Head to head is unavailable right now.</Empty>}
              </Section>
            </div>

            {detail.extras.news.length > 0 && (
              <Section title="Related news">
                <ul className="space-y-2">
                  {detail.extras.news.map((item) => (
                    <li key={item.url}>
                      <a
                        href={item.url}
                        target="_blank"
                        rel="noreferrer noopener"
                        className="flex items-start gap-3 group"
                      >
                        {item.image && (
                          <img
                            src={item.image}
                            alt=""
                            loading="lazy"
                            className="w-16 h-11 object-cover rounded shrink-0 bg-[#141d2f]"
                          />
                        )}
                        <span className="text-[12px] text-gray-300 group-hover:text-[#00ff88] transition leading-snug">
                          {item.title}
                        </span>
                      </a>
                    </li>
                  ))}
                </ul>
              </Section>
            )}
          </>
        )}
      </main>
    </div>
  );
}
