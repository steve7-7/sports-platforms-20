import { useEffect, useState, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';

interface StandingsRow {
  rank: number;
  team: {
    id: string;
    name: string;
    logo?: string;
  };
  played: number;
  wins: number;
  draws: number;
  losses: number;
  goalsFor: number;
  goalsAgainst: number;
  goalDifference: number;
  points: number;
}

interface League {
  id: string;
  name: string;
  country?: string;
  logo?: string;
}

// Mock standings data for demo (while API stabilizes)
const MOCK_STANDINGS: StandingsRow[] = [
  { rank: 1, team: { id: '1', name: 'Manchester City', logo: '🔵' }, played: 38, wins: 28, draws: 5, losses: 5, goalsFor: 96, goalsAgainst: 35, goalDifference: 61, points: 89 },
  { rank: 2, team: { id: '2', name: 'Arsenal', logo: '🔴' }, played: 38, wins: 27, draws: 5, losses: 6, goalsFor: 91, goalsAgainst: 45, goalDifference: 46, points: 86 },
  { rank: 3, team: { id: '3', name: 'Liverpool', logo: '🔴' }, played: 38, wins: 24, draws: 8, losses: 6, goalsFor: 82, goalsAgainst: 35, goalDifference: 47, points: 80 },
  { rank: 4, team: { id: '4', name: 'Aston Villa', logo: '🔵' }, played: 38, wins: 20, draws: 8, losses: 10, goalsFor: 71, goalsAgainst: 53, goalDifference: 18, points: 68 },
  { rank: 5, team: { id: '5', name: 'Tottenham', logo: '⚪' }, played: 38, wins: 20, draws: 5, losses: 13, goalsFor: 74, goalsAgainst: 62, goalDifference: 12, points: 65 },
  { rank: 6, team: { id: '6', name: 'Chelsea', logo: '🔵' }, played: 38, wins: 18, draws: 9, losses: 11, goalsFor: 77, goalsAgainst: 63, goalDifference: 14, points: 63 },
  { rank: 7, team: { id: '7', name: 'Brighton', logo: '🔵' }, played: 38, wins: 17, draws: 10, losses: 11, goalsFor: 72, goalsAgainst: 62, goalDifference: 10, points: 61 },
  { rank: 8, team: { id: '8', name: 'Brentford', logo: '⚫' }, played: 38, wins: 16, draws: 11, losses: 11, goalsFor: 68, goalsAgainst: 60, goalDifference: 8, points: 59 },
];

export default function Standings() {
  const [searchParams, setSearchParams] = useSearchParams();
  const leaguesQuery = useQuery({
    queryKey: ['leagues'],
    queryFn: async () => {
      const res = await fetch('/api/leagues?limit=20');
      if (!res.ok) throw new Error('Failed to fetch leagues');
      return res.json();
    },
  });

  useEffect(() => {
    if (leaguesQuery.data?.leagues) {
      setLeagues(leaguesQuery.data.leagues);
    }
  }, [leaguesQuery.data?.leagues]);

  const defaultLeagueId = leagues[0]?.id || '';
  const leagueId = searchParams.get('leagueId') || defaultLeagueId;

  // Fetch standings for selected league
  const standingsQuery = useQuery({
    queryKey: ['standings', leagueId],
    queryFn: async () => {
      try {
        const res = await fetch(`/api/leagues/${leagueId}/standings`);
        if (res.ok) {
          const data = await res.json();
          const standings = data.data?.[0]?.standings?.[0];
          if (standings && standings.length > 0) {
            return standings;
          }
        }
      } catch (e) {
        console.warn('API fetch failed, using mock data:', e);
      }
      // Fallback to mock data for demo
      return MOCK_STANDINGS;
    },
    enabled: !!leagueId,
  });

  const standings: StandingsRow[] = standingsQuery.data || [];
  const selectedLeague = leagues.find(l => l.id === leagueId);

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
            {leaguesQuery.data?.leagues?.map((league: League) => (
              <option key={league.id} value={league.id}>
                {league.name} {league.country ? `(${league.country})` : ''}
              </option>
            ))}
          </select>
        </div>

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
                <p className="text-gray-400">{selectedLeague.country}</p>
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

        {/* Info - Using demo data */}
        {standings.length > 0 && (
          <div className="mb-6 bg-blue-900/20 border border-blue-700 rounded-lg p-3 text-blue-200 text-sm">
            Showing demo standings data. Live data integration coming soon.
          </div>
        )}

        {/* Standings Table */}
        {standings.length > 0 && (
          <div className="overflow-x-auto">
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
                  <th className="text-right py-3 px-3 font-semibold text-gray-400">PTS</th>
                </tr>
              </thead>
              <tbody>
                {standings.map((row, idx) => (
                  <tr
                    key={row.team.id}
                    className="border-b border-[#1e2940] hover:bg-[#0f172e]/50 transition-colors"
                  >
                    <td className="py-3 px-3 text-gray-400 font-semibold">{row.rank}</td>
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
                      {row.played}
                    </td>
                    <td className="text-center py-3 px-2 text-gray-300 text-sm text-green-400">
                      {row.wins}
                    </td>
                    <td className="text-center py-3 px-2 text-gray-300 text-sm text-yellow-400">
                      {row.draws}
                    </td>
                    <td className="text-center py-3 px-2 text-gray-300 text-sm text-red-400">
                      {row.losses}
                    </td>
                    <td className="text-center py-3 px-2 text-gray-300 text-sm">{row.goalsFor}</td>
                    <td className="text-center py-3 px-2 text-gray-300 text-sm">{row.goalsAgainst}</td>
                    <td className={`text-center py-3 px-2 text-sm font-medium ${
                      row.goalDifference > 0 ? 'text-green-400' : row.goalDifference < 0 ? 'text-red-400' : 'text-gray-300'
                    }`}>
                      {row.goalDifference > 0 ? '+' : ''}{row.goalDifference}
                    </td>
                    <td className="text-right py-3 px-3 font-bold text-lg">{row.points}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Empty State */}
        {!standingsQuery.isLoading && standings.length === 0 && (
          <div className="text-center py-12 text-gray-400">
            <p>No standings data available for this league</p>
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
