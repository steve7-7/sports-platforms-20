import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import type { LeagueSummary, StandingsRow } from '@shared/sports-core';
import { fetchLeagues, fetchStandings } from '@/lib/sports-api';

type League = LeagueSummary;

function getCountryName(country?: { code?: string; name?: string; logo?: string } | string): string {
  if (!country) return '';
  if (typeof country === 'string') return country;
  return country.name || country.code || '';
}


const ZONE_STYLES: Record<string, { bar: string; label: string; text: string }> = {
  champions: { bar: 'bg-blue-500', label: 'Champions League', text: 'text-blue-300' },
  europa: { bar: 'bg-orange-500', label: 'Europa League', text: 'text-orange-300' },
  conference: { bar: 'bg-emerald-500', label: 'Conference League', text: 'text-emerald-300' },
  relegation: { bar: 'bg-red-500', label: 'Relegation', text: 'text-red-300' },
};

function FormBadge({ results }: { results?: ('W' | 'D' | 'L')[] }) {
  if (!results || !results.length) {
    return <span className="text-gray-600 text-xs">—</span>;
  }
  return (
    <div className="flex items-center gap-1">
      {results.map((r, i) => (
        <span
          key={`${r}-${i}`}
          title={r === 'W' ? 'Win' : r === 'D' ? 'Draw' : 'Loss'}
          className={`w-5 h-5 rounded text-[10px] font-bold flex items-center justify-center ${
            r === 'W'
              ? 'bg-green-500/20 text-green-400 border border-green-500/40'
              : r === 'D'
                ? 'bg-gray-500/20 text-gray-300 border border-gray-500/40'
                : 'bg-red-500/20 text-red-400 border border-red-500/40'
          }`}
        >
          {r}
        </span>
      ))}
    </div>
  );
}

function ZoneLegend({ zones }: { zones: string[] }) {
  if (!zones.length) return null;
  return (
    <div className="flex flex-wrap items-center gap-4 mb-3 text-[11px] text-gray-400">
      {zones.map((z) => {
        const style = ZONE_STYLES[z];
        if (!style) return null;
        return (
          <span key={z} className="inline-flex items-center gap-1.5">
            <span className={`w-2.5 h-2.5 rounded-sm ${style.bar}`} />
            {style.label}
          </span>
        );
      })}
    </div>
  );
}

export default function Standings() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [leagues, setLeagues] = useState<League[]>([]);

  const leaguesQuery = useQuery({
    queryKey: ['leagues'],
    queryFn: async () => {
      const data = await fetchLeagues({ limit: 100 });
      return data.leagues as League[];
    },
  });

  useEffect(() => {
    if (leaguesQuery.data) setLeagues(leaguesQuery.data);
  }, [leaguesQuery.data]);

  // The provider lists competitions alphabetically by country, which puts the
  // World Cup first — a tournament with no table for most seasons. Opening on
  // it would show an empty page, so prefer a domestic division by name.
  const defaultLeagueId = useMemo(() => {
    const preferred = /^(premier league|la liga|serie a|bundesliga|ligue 1|eredivisie|primeira liga)$/i;
    const domestic = leagues.find((l) => preferred.test(l.name.trim()));
    return domestic?.id || leagues[0]?.id || '';
  }, [leagues]);
  const leagueId = searchParams.get('leagueId') || defaultLeagueId;
  const selectedLeague = leagues.find(l => l.id === leagueId);
  const season = selectedLeague?.season;

  // Standings need both a league and a season, per the provider's API.
  const standingsQuery = useQuery({
    queryKey: ['standings', leagueId, season],
    queryFn: () => fetchStandings(leagueId, season as number),
    enabled: !!leagueId && !!season,
  });

  const groups = standingsQuery.data?.groups || [];
  const [activeGroup, setActiveGroup] = useState(0);
  const [tableView, setTableView] = useState<'overall' | 'home' | 'away'>('overall');
  const standings: StandingsRow[] = useMemo(
    () => groups[Math.min(activeGroup, Math.max(groups.length - 1, 0))]?.rows || [],
    [groups, activeGroup],
  );

  const activeRows = standings;
  const zones = Array.from(
    new Set(activeRows.map((r) => r.zone).filter((z): z is NonNullable<StandingsRow['zone']> => Boolean(z))),
  );
  const hasSplits = activeRows.some((r) => r.home && r.away);
  const cellStats = (row: StandingsRow) => {
    if (tableView === 'home' && row.home) return row.home;
    if (tableView === 'away' && row.away) return row.away;
    return row;
  };

  return (
    <div className="min-h-screen bg-[#0a1128] text-white">
      {/* Header */}
      <header className="bg-[#0f172e] border-b border-[#1e2940] py-6">
        <div className="max-w-7xl mx-auto px-4">
          <h1 className="text-4xl font-black mb-2">League Standings</h1>
          <p className="text-gray-400">Live standings from football leagues worldwide</p>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 py-12">
        {/* League Selector */}
        <div className="mb-8">
          <label className="block text-sm font-semibold mb-3 text-gray-300">
            Select League
          </label>
          <select
            value={leagueId}
            onChange={(e) => setSearchParams({ leagueId: e.target.value })}
            className="w-full md:w-96 px-4 py-2 rounded-lg bg-[#0f172e] border border-[#1e2940] text-white hover:border-[#2e3a50] focus:border-blue-500 focus:outline-none"
          >
            {leagues.map((league: League) => {
              const countryName = getCountryName(league.country);
              return (
                <option key={league.id} value={league.id}>
                  {league.name} {countryName ? `(${countryName})` : ''}
                </option>
              );
            })}
          </select>
        </div>

        {/* Table view toggle (overall / home / away) */}
        {hasSplits && (
          <div className="mb-6 flex gap-2">
            {(['overall', 'home', 'away'] as const).map((view) => (
              <button
                key={view}
                onClick={() => setTableView(view)}
                className={`px-3 py-1 rounded text-sm capitalize transition-colors ${
                  tableView === view
                    ? 'bg-[#00ff88] text-black font-semibold'
                    : 'bg-[#0f172e] border border-[#1e2940] text-gray-300 hover:border-[#2e3a50]'
                }`}
              >
                {view}
              </button>
            ))}
          </div>
        )}

        {/* Selected League Info */}
        {selectedLeague && (
          <div className="mb-8 flex items-center gap-3">
            {selectedLeague.logo && (
              <img
                src={selectedLeague.logo}
                alt={selectedLeague.name}
                className="w-12 h-12 object-contain"
              />
            )}
            <div>
              <h2 className="text-2xl font-bold">{selectedLeague.name}</h2>
              {selectedLeague.country && (
                <p className="text-gray-400">{getCountryName(selectedLeague.country)}</p>
              )}
            </div>
          </div>
        )}

        {/* Loading State */}
        {standingsQuery.isLoading && (
          <div className="text-center py-12">
            <div className="inline-block animate-spin">
              <div className="w-8 h-8 border-4 border-[#1e2940] border-t-blue-500 rounded-full"></div>
            </div>
            <p className="text-gray-400 mt-4">Loading standings...</p>
          </div>
        )}

        {/* Error State */}
        {standingsQuery.isError && (
          <div className="mb-6 bg-red-900/20 border border-red-700 rounded-lg p-4 text-red-200">
            <p className="font-semibold">Failed to load standings</p>
            <p className="text-sm mt-1">
              {standingsQuery.error instanceof Error ? standingsQuery.error.message : 'Unknown error'}
            </p>
            <button
              onClick={() => standingsQuery.refetch()}
              className="mt-3 px-3 py-1 bg-red-700 hover:bg-red-600 rounded text-sm transition-colors"
            >
              Retry
            </button>
          </div>
        )}

        {/* Group tabs (a league may publish several tables, e.g. group stage) */}
        {groups.length > 1 && (
          <div className="flex flex-wrap gap-2 mb-4">
            {groups.map((group, idx) => (
              <button
                key={group.name}
                onClick={() => setActiveGroup(idx)}
                className={`px-3 py-1 rounded text-sm transition-colors ${
                  idx === activeGroup
                    ? 'bg-blue-600 text-white font-semibold'
                    : 'bg-[#0f172e] border border-[#1e2940] text-gray-300 hover:border-[#2e3a50]'
                }`}
              >
                {group.name}
              </button>
            ))}
          </div>
        )}

        {/* Standings Table */}
        {standings.length > 0 && (
          <div className="overflow-x-auto">
            <ZoneLegend zones={zones} />
            <table className="w-full">
              <thead>
                <tr className="border-b border-[#1e2940] bg-[#0f172e]">
                  <th className="text-left py-3 px-3 font-semibold text-gray-400">#</th>
                  <th className="text-left py-3 px-3 font-semibold text-gray-400">Team</th>
                  <th className="text-center py-3 px-2 font-semibold text-gray-400 text-sm">P</th>
                  <th className="text-center py-3 px-2 font-semibold text-gray-400 text-sm">W</th>
                  <th className="text-center py-3 px-2 font-semibold text-gray-400 text-sm">D</th>
                  <th className="text-center py-3 px-2 font-semibold text-gray-400 text-sm">L</th>
                  <th className="text-center py-3 px-2 font-semibold text-gray-400 text-sm">GF</th>
                  <th className="text-center py-3 px-2 font-semibold text-gray-400 text-sm">GA</th>
                  <th className="text-center py-3 px-2 font-semibold text-gray-400 text-sm">GD</th>
                  <th className="text-center py-3 px-2 font-semibold text-gray-400 text-sm">FORM</th>
                  <th className="text-right py-3 px-3 font-semibold text-gray-400">PTS</th>
                </tr>
              </thead>
              <tbody>
                {standings.map((row, idx) => (
                  <tr
                    key={row.team.id}
                    className="border-b border-[#1e2940] hover:bg-[#0f172e]/50 transition-colors"
                  >
                    <td className="py-3 px-3 text-gray-400 font-semibold">
                      <span className="inline-flex items-center gap-2">
                        {row.zone && (
                          <span
                            className={`w-1 h-5 rounded-sm ${ZONE_STYLES[row.zone]?.bar || ''}`}
                            title={ZONE_STYLES[row.zone]?.label}
                          />
                        )}
                        {row.rank}
                      </span>
                    </td>
                    <td className="py-3 px-3 flex items-center gap-2">
                      {row.team.logo && (
                        <img
                          src={row.team.logo}
                          alt={row.team.name}
                          className="w-6 h-6 object-contain"
                        />
                      )}
                      <span className="font-medium">{row.team.name}</span>
                    </td>
                    <td className="text-center py-3 px-2 text-gray-300 text-sm">
                      {cellStats(row).played}
                    </td>
                    <td className="text-center py-3 px-2 text-gray-300 text-sm text-green-400">
                      {cellStats(row).wins}
                    </td>
                    <td className="text-center py-3 px-2 text-gray-300 text-sm text-yellow-400">
                      {cellStats(row).draws}
                    </td>
                    <td className="text-center py-3 px-2 text-gray-300 text-sm text-red-400">
                      {cellStats(row).losses}
                    </td>
                    <td className="text-center py-3 px-2 text-gray-300 text-sm">{cellStats(row).goalsFor}</td>
                    <td className="text-center py-3 px-2 text-gray-300 text-sm">{cellStats(row).goalsAgainst}</td>
                    <td className={`text-center py-3 px-2 text-sm font-medium ${
                      cellStats(row).goalDifference > 0 ? 'text-green-400' : cellStats(row).goalDifference < 0 ? 'text-red-400' : 'text-gray-300'
                    }`}>
                      {cellStats(row).goalDifference > 0 ? '+' : ''}{cellStats(row).goalDifference}
                    </td>
                    <td className="text-center py-3 px-2">
                      <div className="flex justify-center">
                        <FormBadge results={row.form} />
                      </div>
                    </td>
                    <td className="text-right py-3 px-3 font-bold text-lg">
                      {row.points}
                      {row.pointsPerGame != null && (
                        <span className="block text-[10px] font-normal text-gray-500">
                          {row.pointsPerGame.toFixed(2)} ppg
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Empty State */}
        {leaguesQuery.isError && (
          <div className="mb-6 bg-red-900/20 border border-red-700 rounded-lg p-4 text-red-200">
            <p className="font-semibold">Failed to load leagues</p>
            <p className="text-sm mt-1">
              {leaguesQuery.error instanceof Error ? leaguesQuery.error.message : 'Unknown error'}
            </p>
          </div>
        )}

        {!standingsQuery.isLoading && !standingsQuery.isError && standings.length === 0 && (
          <div className="text-center py-12 text-gray-400">
            {season ? (
              <>
                <p className="text-gray-300">
                  {selectedLeague?.name ?? 'This competition'} has no league table for {season}.
                </p>
                <p className="text-sm mt-2 max-w-xl mx-auto">
                  Cup and international competitions usually publish group tables only while the tournament is
                  running. Pick a domestic league from the selector above for a full season table.
                </p>
              </>
            ) : (
              <p>Select a league to load its standings</p>
            )}
          </div>
        )}
      </main>

      {/* Footer */}
      <footer className="bg-[#0f172e] border-t border-[#1e2940] py-8 mt-12">
        <div className="max-w-7xl mx-auto px-4 text-center text-sm text-gray-500">
          <p>Live league standings updated in real-time</p>
        </div>
      </footer>
    </div>
  );
}
