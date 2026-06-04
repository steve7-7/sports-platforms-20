import { ChevronLeft, ChevronRight, Star, Heart, BarChart3, Bell, Search, Menu, LogOut, Moon, Zap, TrendingUp, Eye } from 'lucide-react';
import { useState } from 'react';
import { motion } from 'framer-motion';
import LiveScoreCard from '@/components/LiveScoreCard';
import SportsNewsSection from '@/components/SportsNewsSection';
import LeagueGrid from '@/components/LeagueGrid';
import LeagueStandings from '@/components/LeagueStandings';
import TopScorers from '@/components/TopScorers';
import { useLiveMatches } from '@/hooks/useLiveMatches';
import MatchSkeleton from '@/components/MatchSkeleton';

const container = {
  hidden: {},
  show: {
    transition: {
      staggerChildren: 0.15,
    },
  },
};

const item = {
  hidden: {
    opacity: 0,
    y: 40,
  },
  show: {
    opacity: 1,
    y: 0,
  },
};

const stats = [
  { id: 1, value: '54', label: 'MATCHES' },
  { id: 2, value: '12', label: 'LEAGUES' },
  { id: 3, value: '98', label: 'EVENTS' },
  { id: 4, value: '2.5M+', label: 'USERS' },
];

export default function Index() {
  const [activeTab, setActiveTab] = useState('all');
  const { matches, loading, error } = useLiveMatches();

  return (
    <div className="min-h-screen bg-[#0a1128] text-white">
      {/* Header */}
      <header className="bg-[#0f172e] border-b border-[#1e2940] sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-4 py-4">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 bg-[#00ff88] rounded flex items-center justify-center text-black font-bold">
                S
              </div>
              <div className="flex flex-col">
                <motion.span
                  animate={{
                    backgroundPosition: [
                      "0% 50%",
                      "100% 50%",
                      "0% 50%",
                    ],
                  }}
                  transition={{
                    duration: 10,
                    repeat: Infinity,
                    ease: "linear",
                  }}
                  style={{
                    backgroundSize: "300% 300%",
                  }}
                  className="
                    font-bold
                    text-lg
                    bg-gradient-to-r
                    from-cyan-400
                    via-green-400
                    to-blue-500
                    text-transparent
                    bg-clip-text
                  "
                >
                  ScoreHub
                </motion.span>
                <span className="text-xs text-gray-400">Every Score, Every Moment</span>
              </div>
            </div>
            <nav className="hidden md:flex items-center gap-6 text-sm">
              <a href="#" className="hover:text-[#00ff88] transition">Home</a>
              <a href="#" className="hover:text-[#00ff88] transition">Live Scores</a>
              <a href="#" className="hover:text-[#00ff88] transition">Fixtures</a>
              <a href="#" className="hover:text-[#00ff88] transition">Leagues</a>
              <a href="#" className="hover:text-[#00ff88] transition">News</a>
              <a href="#" className="hover:text-[#00ff88] transition">Teams</a>
              <a href="#" className="hover:text-[#00ff88] transition">Stats</a>
            </nav>
            <div className="flex items-center gap-4">
              <div className="hidden md:flex items-center bg-[#141d2f] rounded-lg px-3 py-2 text-sm">
                <Search className="w-4 h-4 text-gray-400 mr-2" />
                <input type="text" placeholder="Search teams, matches, leagues" className="bg-transparent outline-none w-40" />
              </div>
              <button className="p-2 hover:bg-[#141d2f] rounded"><Moon className="w-5 h-5" /></button>
              <button className="p-2 hover:bg-[#141d2f] rounded"><Bell className="w-5 h-5" /></button>
              <button className="px-4 py-2 bg-[#00ff88] text-black font-bold rounded text-sm hover:bg-[#00e67e] transition">Login</button>
            </div>
          </div>

          {/* Sport Categories */}
          <div className="flex gap-4 overflow-x-auto pb-2 text-sm scrollbar-hide">
            <button className="flex items-center gap-2 px-3 py-2 bg-[#141d2f] rounded hover:bg-[#1e2940] transition whitespace-nowrap">
              <span>⚽</span> All Sports
            </button>
            <button className="flex items-center gap-2 px-3 py-2 bg-[#00ff88] text-black rounded font-bold whitespace-nowrap">
              <span>⚽</span> Football
            </button>
            <button className="flex items-center gap-2 px-3 py-2 bg-[#141d2f] rounded hover:bg-[#1e2940] transition whitespace-nowrap">
              🏀 Basketball
            </button>
            <button className="flex items-center gap-2 px-3 py-2 bg-[#141d2f] rounded hover:bg-[#1e2940] transition whitespace-nowrap">
              🎾 Tennis
            </button>
            <button className="flex items-center gap-2 px-3 py-2 bg-[#141d2f] rounded hover:bg-[#1e2940] transition whitespace-nowrap">
              ⚾ Baseball
            </button>
            <button className="flex items-center gap-2 px-3 py-2 bg-[#141d2f] rounded hover:bg-[#1e2940] transition whitespace-nowrap">
              🏒 Ice Hockey
            </button>
            <button className="flex items-center gap-2 px-3 py-2 bg-[#141d2f] rounded hover:bg-[#1e2940] transition whitespace-nowrap">
              🏉 Rugby
            </button>
            <button className="flex items-center gap-2 px-3 py-2 bg-[#141d2f] rounded hover:bg-[#1e2940] transition whitespace-nowrap">
              🎮 Esports
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 py-8">
        {/* Hero Section */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-8">
          {/* Left Hero Content */}
          <div className="lg:col-span-2">
            <div className="bg-gradient-to-br from-[#141d2f] to-[#0a1128] rounded-lg p-8 mb-6 relative overflow-hidden">
              <div className="absolute inset-0 opacity-10 bg-center" style={{backgroundImage: 'url("data:image/svg+xml,%3Csvg width="60" height="60" viewBox="0 0 60 60" xmlns="http://www.w3.org/2000/svg"%3E%3Cg fill="none" fill-rule="evenodd"%3E%3Cg fill="%23ffffff" fill-opacity="0.1"%3E%3Cpath d="M36 34v-4h-2v4h-4v2h4v4h2v-4h4v-2h-4zm0-30V0h-2v4h-4v2h4v4h2V6h4V4h-4zM6 34v-4H4v4H0v2h4v4h2v-4h4v-2H6zM6 4V0H4v4H0v2h4v4h2V6h4V4H6z"/%3E%3C/g%3E%3C/g%3E%3C/svg%3E")'}} />

              <motion.div
                animate={{
                  scale: [1, 1.2, 1],
                  opacity: [0.3, 0.6, 0.3],
                }}
                transition={{
                  duration: 8,
                  repeat: Infinity,
                  ease: "easeInOut",
                }}
                className="absolute top-0 right-0 w-[500px] h-[500px] rounded-full bg-cyan-500/20 blur-[150px]"
              />
              
              <div className="relative z-10">
                <div className="flex items-start justify-between mb-8">
                  <motion.div
                    initial={{ opacity: 0, y: 80 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{
                      duration: 0.8,
                      ease: "easeOut",
                    }}
                  >
                    <h1 className="text-7xl font-black mb-2">
                      Every Score.
                      <br />
                      <span className="text-[#00ff88]">Every Moment.</span>
                    </h1>
                  </motion.div>
                  <div className="text-right">
                    <div className="flex items-center gap-2 text-sm text-gray-400 mb-4">
                      <span className="w-2 h-2 bg-red-500 rounded-full animate-pulse"></span>
                      <span>UEFA Champions League</span>
                    </div>
                    <span className="text-xs font-bold px-2 py-1 bg-red-500 text-white rounded">● LIVE</span>
                  </div>
                </div>

                <p className="text-gray-300 mb-6">Real-time live scores, stats, fixtures and results from your favorite leagues and teams.</p>

                <div className="flex gap-4 mb-8">
                  <button className="px-6 py-3 bg-[#00ff88] text-black font-bold rounded hover:bg-[#00e67e] transition flex items-center gap-2">
                    <Zap className="w-4 h-4" /> Live Scores
                  </button>
                  <button className="px-6 py-3 bg-[#141d2f] text-white font-bold rounded hover:bg-[#1e2940] transition">
                    Upcoming Fixtures
                  </button>
                </div>

                <motion.div
                  variants={container}
                  initial="hidden"
                  animate="show"
                  className="grid grid-cols-4 gap-5"
                >
                  {stats.map((stat) => (
                    <motion.div
                      key={stat.id}
                      variants={item}
                      className="bg-[#0a1128] rounded-lg p-4"
                    >
                      <div className="text-2xl font-bold text-[#00ff88]">{stat.value}</div>
                      <div className="text-xs text-gray-400">{stat.label}</div>
                    </motion.div>
                  ))}
                </motion.div>
              </div>
            </div>

            {/* Live Now */}
            <div>
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-xl font-bold">● Live Now</h3>
                <button className="text-[#00ff88] text-sm hover:underline">
                  View all ({matches.length})
                </button>
              </div>
              <div className="bg-[#141d2f] rounded-lg overflow-hidden">
                {loading ? (
                  <div className="flex gap-6 whitespace-nowrap p-4">
                    {[1, 2, 3, 4].map((i) => (
                      <div key={i} className="bg-[#0a1128] rounded p-3 min-w-[120px] h-12 animate-pulse" />
                    ))}
                  </div>
                ) : matches.length > 0 ? (
                  <motion.div
                    animate={{
                      x: ["-0%", "-100%"],
                    }}
                    transition={{
                      duration: 20,
                      repeat: Infinity,
                      ease: "linear",
                    }}
                    className="flex gap-6 whitespace-nowrap p-4"
                  >
                    {[...matches, ...matches].map((match, i) => (
                      <motion.div
                        key={`${match.id}-${i}`}
                        whileHover={{
                          y: -8,
                          scale: 1.02,
                        }}
                        transition={{
                          type: "spring",
                          stiffness: 400,
                        }}
                        className="bg-[#0a1128] rounded p-3 min-w-[120px] text-center text-sm flex-shrink-0"
                      >
                        <div className="mb-2">
                          <div className="font-bold text-xs mb-1">{match.minute}'</div>
                          <div className="text-xs text-gray-400 mb-1">
                            {match.homeTeam.slice(0, 3).toUpperCase()} {match.homeScore} - {match.awayScore}{' '}
                            {match.awayTeam.slice(0, 3).toUpperCase()}
                          </div>
                        </div>
                      </motion.div>
                    ))}
                  </motion.div>
                ) : (
                  <div className="p-4 text-center text-gray-400 text-sm">
                    {error ? 'Error loading matches' : 'No live matches available'}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Right Featured Match */}
          <motion.div
            animate={{
              y: [0, -10, 0],
            }}
            transition={{
              duration: 4,
              repeat: Infinity,
              ease: "easeInOut",
            }}
          >
            {loading ? (
              <MatchSkeleton />
            ) : matches.length > 0 ? (
              <LiveScoreCard
                id={matches[0].id}
                homeTeam={matches[0].homeTeam}
                awayTeam={matches[0].awayTeam}
                homeLogo="⚽"
                awayLogo="⚽"
                homeScore={matches[0].homeScore}
                awayScore={matches[0].awayScore}
                minute={matches[0].minute}
                possessionHome={matches[0].possessionHome || 50}
                possessionAway={matches[0].possessionAway || 50}
                shotsHome={matches[0].shotsHome || 0}
                shotsAway={matches[0].shotsAway || 0}
              />
            ) : (
              <div className="bg-[#141d2f] rounded-xl p-6 border border-[#1e2940] text-center">
                <p className="text-gray-400">{error ? 'Error loading match' : 'No live matches'}</p>
              </div>
            )}
          </motion.div>
        </div>

        {/* All Matches Section */}
        <div className="mt-16">
          <div className="flex items-center justify-between mb-6">
            <h2 className="text-2xl font-bold">All Matches Today</h2>
            <div className="text-sm text-gray-400">
              Total: {matches.length} matches
            </div>
          </div>

          {loading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {[1, 2, 3, 4, 5, 6].map((i) => (
                <div key={i} className="bg-[#141d2f] rounded-lg p-4 animate-pulse h-24" />
              ))}
            </div>
          ) : matches.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {matches.map((match) => (
                <motion.div
                  key={match.id}
                  initial={{ opacity: 0, y: 20 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ duration: 0.3 }}
                  className="bg-[#141d2f] border border-[#1e2940] rounded-lg p-4 hover:border-[#00E5A8] transition cursor-pointer"
                >
                  {/* League */}
                  <div className="text-xs text-gray-400 mb-3 font-semibold uppercase">
                    {match.league || 'Football'}
                  </div>

                  {/* Match Info */}
                  <div className="mb-4">
                    <div className="flex items-center justify-between mb-3">
                      <div className="flex-1">
                        <div className="text-sm font-bold truncate">{match.homeTeam}</div>
                      </div>
                      <div className="mx-2 text-xl font-black text-[#00E5A8]">
                        {match.homeScore}
                      </div>
                    </div>

                    <div className="flex items-center justify-between">
                      <div className="flex-1">
                        <div className="text-sm font-bold truncate">{match.awayTeam}</div>
                      </div>
                      <div className="mx-2 text-xl font-black text-[#00E5A8]">
                        {match.awayScore}
                      </div>
                    </div>
                  </div>

                  {/* Status & Time */}
                  <div className="border-t border-[#1e2940] pt-3 flex items-center justify-between">
                    <span className="text-xs font-semibold uppercase">
                      {match.status === 'live' ? (
                        <span className="inline-flex items-center gap-1">
                          <span className="w-2 h-2 bg-red-500 rounded-full animate-pulse" />
                          Live
                        </span>
                      ) : (
                        <span>{match.minute}' {match.status}</span>
                      )}
                    </span>
                    <span className="text-xs text-gray-400">
                      {match.minute}' — {match.status}
                    </span>
                  </div>

                  {/* Stats Preview (if available) */}
                  {match.possessionHome !== undefined && (
                    <div className="mt-3 space-y-2">
                      <div className="flex justify-between text-xs text-gray-400">
                        <span>Possession</span>
                      </div>
                      <div className="h-1.5 bg-[#0a1128] rounded-full overflow-hidden">
                        <div
                          className="h-full bg-[#00C2FF]"
                          style={{ width: `${match.possessionHome || 50}%` }}
                        />
                      </div>
                    </div>
                  )}
                </motion.div>
              ))}
            </div>
          ) : (
            <div className="bg-[#141d2f] rounded-lg p-8 text-center">
              <p className="text-gray-400">
                {error ? 'Error loading matches' : 'No matches available'}
              </p>
            </div>
          )}
        </div>

        {/* Three Column Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mt-16">
          {/* Popular Leagues */}
          <div>
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold">Popular Leagues</h3>
              <button className="text-[#00ff88] text-sm hover:underline">View All</button>
            </div>
            <div className="space-y-2">
              {[
                { icon: '🔵', name: 'Premier League', count: '20 Teams' },
                { icon: '⚪', name: 'UEFA Champions League', count: '32 Teams' },
                { icon: '🟠', name: 'La Liga', count: '20 Teams' },
                { icon: '🔵', name: 'Serie A', count: '20 Teams' },
                { icon: '🔴', name: 'Bundesliga', count: '18 Teams' },
                { icon: '⚪', name: 'Ligue 1', count: '18 Teams' },
                { icon: '🔴', name: 'MLS', count: '28 Teams' },
              ].map((league, i) => (
                <motion.div
                  key={i}
                  initial={{ x: -100, opacity: 0 }}
                  whileInView={{
                    x: 0,
                    opacity: 1,
                  }}
                  viewport={{ once: true }}
                  transition={{
                    duration: 0.6,
                  }}
                  className="bg-[#141d2f] rounded p-3 flex items-center justify-between hover:bg-[#1e2940] transition cursor-pointer"
                >
                  <div className="flex items-center gap-3">
                    <span className="text-2xl">{league.icon}</span>
                    <div>
                      <div className="font-bold text-sm">{league.name}</div>
                      <div className="text-xs text-gray-400">{league.count}</div>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-gray-400" />
                </motion.div>
              ))}
            </div>
          </div>

          {/* Live Scores - All Matches */}
          <div>
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold">Live Scores</h3>
              <div className="text-xs text-gray-400">{matches.length} matches</div>
            </div>

            <div className="space-y-2 mb-4">
              <div className="flex gap-2 overflow-x-auto">
                {['All', 'Live', 'HT', 'Today', 'Favorites'].map((tab, i) => (
                  <button key={i} className={`px-3 py-1 rounded text-sm whitespace-nowrap ${tab === 'All' ? 'bg-[#00ff88] text-black font-bold' : 'bg-[#141d2f] hover:bg-[#1e2940]'}`}>
                    {tab}
                  </button>
                ))}
              </div>
            </div>

            {loading ? (
              <div className="space-y-3">
                {[1, 2, 3, 4, 5].map((i) => (
                  <div key={i} className="bg-[#141d2f] rounded p-3 h-16 animate-pulse" />
                ))}
              </div>
            ) : (
              <div className="space-y-3 max-h-[800px] overflow-y-auto">
                {matches.map((match) => (
                  <motion.div
                    key={match.id}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    className="bg-[#141d2f] rounded p-3 border border-[#1e2940] hover:border-[#00ff88] transition"
                  >
                    <div className="text-xs text-gray-400 mb-2 uppercase font-semibold">{match.league || 'Football'}</div>
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex-1">
                        <div className="text-xs font-bold truncate">{match.homeTeam}</div>
                      </div>
                      <span className="text-[#00ff88] font-bold mx-2">{match.homeScore}</span>
                      <span className="text-gray-400 text-xs">-</span>
                      <span className="text-[#00ff88] font-bold mx-2">{match.awayScore}</span>
                      <div className="flex-1 text-right">
                        <div className="text-xs font-bold truncate">{match.awayTeam}</div>
                      </div>
                    </div>
                    <div className="flex items-center justify-between text-xs text-gray-400">
                      <span>
                        {match.status === 'live' ? (
                          <span className="inline-flex items-center gap-1 text-red-400">
                            <span className="w-1.5 h-1.5 bg-red-500 rounded-full animate-pulse" /> LIVE
                          </span>
                        ) : (
                          <span>{match.minute}'</span>
                        )}
                      </span>
                      <span>{match.status}</span>
                      {match.possessionHome !== undefined && (
                        <span>{match.possessionHome}% possession</span>
                      )}
                    </div>
                  </motion.div>
                ))}
              </div>
            )}

            {!loading && matches.length === 0 && (
              <div className="text-center py-8 text-gray-400">
                <p>No matches available</p>
              </div>
            )}
          </div>

          {/* Standings & Stats */}
          <div>
            <h3 className="text-lg font-bold mb-4">Standings</h3>
            <div className="bg-[#141d2f] rounded-lg p-4 mb-6 border border-[#1e2940]">
              <div className="flex items-center gap-2 mb-4">
                <span className="px-3 py-1 bg-[#00ff88] text-black text-xs font-bold rounded">PLE</span>
                <span className="text-sm">La Liga</span>
                <button className="ml-auto text-gray-400 hover:text-white"><Star className="w-4 h-4" /></button>
              </div>

              <table className="w-full text-xs mb-4">
                <thead>
                  <tr className="text-gray-400 border-b border-[#1e2940]">
                    <th className="text-left py-2">#</th>
                    <th className="text-left">Team</th>
                    <th className="text-center">P</th>
                    <th className="text-center">W</th>
                    <th className="text-center">D</th>
                  </tr>
                </thead>
                <tbody>
                  {[
                    { pos: 1, team: 'Arsenal', p: 37, w: 61, d: 89 },
                    { pos: 2, team: 'Man City', p: 37, w: 45, d: 85 },
                    { pos: 3, team: 'Liverpool', p: 37, w: 41, d: 78 },
                    { pos: 4, team: 'Aston Villa', p: 37, w: 39, d: 68 },
                    { pos: 5, team: 'Tottenham', p: 37, w: 13, d: 63 },
                  ].map((row, i) => (
                    <tr key={i} className="border-b border-[#1e2940] hover:bg-[#0a1128]">
                      <td className="py-2 font-bold">{row.pos}</td>
                      <td>{row.team}</td>
                      <td className="text-center">{row.p}</td>
                      <td className="text-center">{row.w}</td>
                      <td className="text-center">{row.d}</td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <button className="text-[#00ff88] text-xs hover:underline">View Full Table →</button>
            </div>

            {/* Match Statistics */}
            <h3 className="text-lg font-bold mb-4">Match Statistics</h3>
            <div className="bg-[#141d2f] rounded-lg p-4 border border-[#1e2940]">
              <div className="flex items-center gap-2 mb-4">
                <div className="w-6 h-6 bg-red-600 rounded flex items-center justify-center text-xs">🔴</div>
                <span className="text-sm font-bold">ARS</span>
                <span className="ml-auto text-[#00ff88] font-bold">2 - 1</span>
                <span className="text-sm font-bold">CHE</span>
                <div className="w-6 h-6 bg-blue-600 rounded flex items-center justify-center text-xs">🔵</div>
              </div>

              <div className="space-y-3">
                <div>
                  <div className="flex justify-between text-xs mb-1">
                    <span>Shots</span>
                    <span className="text-gray-400">8 — 6</span>
                  </div>
                  <div className="flex gap-1">
                    <div className="flex-1 h-2 bg-red-600 rounded-l" style={{width: '55%'}}></div>
                    <div className="flex-1 h-2 bg-blue-600 rounded-r" style={{width: '45%'}}></div>
                  </div>
                </div>
                <div>
                  <div className="flex justify-between text-xs mb-1">
                    <span>Shots on Target</span>
                    <span className="text-gray-400">6 — 2</span>
                  </div>
                  <div className="flex gap-1">
                    <div className="flex-1 h-2 bg-red-600 rounded-l" style={{width: '75%'}}></div>
                    <div className="flex-1 h-2 bg-blue-600 rounded-r" style={{width: '25%'}}></div>
                  </div>
                </div>
                <div>
                  <div className="flex justify-between text-xs mb-1">
                    <span>Corners</span>
                    <span className="text-gray-400">4 — 2</span>
                  </div>
                  <div className="flex gap-1">
                    <div className="flex-1 h-2 bg-red-600 rounded-l" style={{width: '67%'}}></div>
                    <div className="flex-1 h-2 bg-blue-600 rounded-r" style={{width: '33%'}}></div>
                  </div>
                </div>
              </div>

              <button className="w-full text-[#00ff88] text-xs hover:underline mt-4">View Full Stats →</button>
            </div>
          </div>
        </div>

        {/* Latest News */}
        <div className="mt-12 mb-8">
          <div className="flex items-center justify-between mb-6">
            <h3 className="text-2xl font-bold">Latest News</h3>
            <button className="text-[#00ff88] text-sm hover:underline">View all News →</button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              {
                title: 'Official: Mbappé signs new deal with Real Madrid',
                subtitle: 'Kylian Mbappé has signed a new contract until 2029.',
                time: '15m ago',
                image: '🔴'
              },
              {
                title: 'Arsenal extend lead at the top after win against Chelsea',
                subtitle: 'Arsenal beat Chelsea 2-1 in a thrilling London derby at Emirates.',
                time: '20m ago',
                image: '⚪'
              },
              {
                title: 'Champions League final bracket confirmed',
                subtitle: 'All teams are now set for the final in London.',
                time: '1h ago',
                image: '🏆'
              },
              {
                title: 'Salah returns to training ahead of weekend clash',
                subtitle: 'Mohamed Salah could be back in action this weekend.',
                time: '2h ago',
                image: '⚽'
              },
            ].map((article, i) => (
              <div key={i} className="bg-[#141d2f] rounded-lg overflow-hidden hover:border-[#00ff88] border border-[#1e2940] transition cursor-pointer">
                <div className="h-32 bg-gradient-to-br from-[#0a1128] to-[#1e2940] flex items-center justify-center text-5xl">
                  {article.image}
                </div>
                <div className="p-4">
                  <h4 className="font-bold text-sm line-clamp-2 mb-2">{article.title}</h4>
                  <p className="text-xs text-gray-400 line-clamp-2 mb-3">{article.subtitle}</p>
                  <div className="text-xs text-gray-500">{article.time}</div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Features Section */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-12">
          {[
            { icon: '⚡', title: 'Real-time Updates', desc: 'Instantly as they happen' },
            { icon: '📊', title: 'In-depth Statistics', desc: 'Detailed team & player data' },
            { icon: '🔔', title: 'Personalized Alerts', desc: 'Instant notifications' },
            { icon: '⚽', title: 'All Sports Covered', desc: 'Football, Basketball, Tennis' },
          ].map((feature, i) => (
            <div key={i} className="bg-[#141d2f] rounded-lg p-6 border border-[#1e2940] hover:border-[#00ff88] transition">
              <div className="text-3xl mb-3">{feature.icon}</div>
              <h4 className="font-bold text-sm mb-1">{feature.title}</h4>
              <p className="text-xs text-gray-400">{feature.desc}</p>
            </div>
          ))}
        </div>

        {/* Sports News Section */}
        <SportsNewsSection />

        {/* League Grid */}
        <LeagueGrid />

        {/* League Standings */}
        <LeagueStandings />

        {/* Top Scorers */}
        <TopScorers />
      </main>

      {/* Footer */}
      <footer className="bg-[#0f172e] border-t border-[#1e2940] py-8">
        <div className="max-w-7xl mx-auto px-4">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-8 mb-8">
            <div>
              <h4 className="font-bold mb-3 text-sm">Quick Links</h4>
              <ul className="space-y-2 text-xs text-gray-400">
                <li><a href="#" className="hover:text-[#00ff88]">Home</a></li>
                <li><a href="#" className="hover:text-[#00ff88]">Live Scores</a></li>
                <li><a href="#" className="hover:text-[#00ff88]">News</a></li>
                <li><a href="#" className="hover:text-[#00ff88]">Teams</a></li>
              </ul>
            </div>
            <div>
              <h4 className="font-bold mb-3 text-sm">Leagues</h4>
              <ul className="space-y-2 text-xs text-gray-400">
                <li><a href="#" className="hover:text-[#00ff88]">Premier League</a></li>
                <li><a href="#" className="hover:text-[#00ff88]">La Liga</a></li>
                <li><a href="#" className="hover:text-[#00ff88]">Bundesliga</a></li>
                <li><a href="#" className="hover:text-[#00ff88]">Champions League</a></li>
              </ul>
            </div>
            <div>
              <h4 className="font-bold mb-3 text-sm">Support</h4>
              <ul className="space-y-2 text-xs text-gray-400">
                <li><a href="#" className="hover:text-[#00ff88]">About Us</a></li>
                <li><a href="#" className="hover:text-[#00ff88]">Contact</a></li>
                <li><a href="#" className="hover:text-[#00ff88]">Privacy Policy</a></li>
                <li><a href="#" className="hover:text-[#00ff88]">Terms of Use</a></li>
              </ul>
            </div>
            <div>
              <h4 className="font-bold mb-3 text-sm">Download Our App</h4>
              <div className="space-y-2">
                <div className="flex items-center gap-2 text-xs">
                  <span>📱</span>
                  <span>Google Play</span>
                </div>
                <div className="flex items-center gap-2 text-xs">
                  <span>🍎</span>
                  <span>App Store</span>
                </div>
              </div>
            </div>
          </div>

          <div className="border-t border-[#1e2940] pt-6 flex items-center justify-between text-xs text-gray-400">
            <div className="flex items-center gap-3">
              <div className="w-6 h-6 bg-[#00ff88] rounded flex items-center justify-center text-black text-xs font-bold">
                S
              </div>
              <span>ScoreHub © 2024 ScoreHub. All rights reserved.</span>
            </div>
            <div className="flex gap-3">
              <a href="#" className="hover:text-[#00ff88]">🐦</a>
              <a href="#" className="hover:text-[#00ff88]">📘</a>
              <a href="#" className="hover:text-[#00ff88]">📷</a>
              <a href="#" className="hover:text-[#00ff88]">📺</a>
              <a href="#" className="hover:text-[#00ff88]">🎵</a>
            </div>
          </div>

          <div className="text-center mt-4 text-xs text-gray-500">
            Made with <span className="text-red-500">❤️</span> for sports fans
          </div>
        </div>
      </footer>
    </div>
  );
}
