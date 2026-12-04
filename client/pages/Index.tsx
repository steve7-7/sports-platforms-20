import { ChevronLeft, ChevronRight, Star, Heart, BarChart3, Bell, Search, Menu, LogOut, Moon, Zap, TrendingUp, Eye } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import LiveScoreCard from '@/components/LiveScoreCard';
import SportsNewsSection from '@/components/SportsNewsSection';
import LeagueGrid from '@/components/LeagueGrid';
import LeagueStandings from '@/components/LeagueStandings';
import TopScorers from '@/components/TopScorers';
import HeroSection from '@/components/HeroSection';
import LiveDataStatus from '@/components/LiveDataStatus';
import SnapshotBadge from '@/components/SnapshotBadge';
import { useLiveMatches } from '@/hooks/useLiveMatches';
import { useLeagues } from '@/hooks/useLeagues';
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
  const navigate = useNavigate();
  const { matches, loading, error, liveCount, source, snapshot, updatedAt } = useLiveMatches({
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
  });
  const { leagues, loading: leaguesLoading, error: leaguesError } = useLeagues();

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
              <Link to="/" className="hover:text-[#00ff88] transition">Home</Link>
              <a href="#" className="hover:text-[#00ff88] transition">Live Scores</a>
              <a href="#" className="hover:text-[#00ff88] transition">Fixtures</a>
              <a href="#" className="hover:text-[#00ff88] transition">Leagues</a>
              <a href="#" className="hover:text-[#00ff88] transition">News</a>
              <a href="#" className="hover:text-[#00ff88] transition">Teams</a>
              <Link to="/basketball" className="hover:text-[#00ff88] transition">Basketball</Link>
              <Link to="/nfl" className="hover:text-[#00ff88] transition">NFL</Link>
              <Link to="/players" className="hover:text-[#00ff88] transition">Players</Link>
              <Link to="/movies" className="hover:text-[#00ff88] transition">Movies</Link>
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
            <button
              type="button"
              onClick={() => navigate('/')}
              className="flex items-center gap-2 px-3 py-2 bg-[#00ff88] text-black rounded font-bold whitespace-nowrap"
            >
              <span>⚽</span> Football
            </button>
            <button
              type="button"
              onClick={() => navigate('/basketball')}
              className="flex items-center gap-2 px-3 py-2 bg-[#141d2f] rounded hover:bg-[#1e2940] transition whitespace-nowrap"
            >
              🏀 Basketball
            </button>
            <button
              type="button"
              onClick={() => navigate('/nfl')}
              className="flex items-center gap-2 px-3 py-2 bg-[#141d2f] rounded hover:bg-[#1e2940] transition whitespace-nowrap"
            >
              🏈 NFL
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

      <HeroSection />

      <main className="max-w-7xl mx-auto px-4 py-8">
        <LiveDataStatus />

        {/* Three Column Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mt-8">
          {/* Popular Leagues */}
          <div>
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold">Popular Leagues</h3>
              <button className="text-[#00ff88] text-sm hover:underline">View All</button>
            </div>
            <div className="space-y-2">
              {leaguesLoading ? (
                <div className="space-y-2">
                  {[1, 2, 3, 4, 5].map((i) => (
                    <div key={i} className="bg-[#141d2f] rounded p-3 h-12 animate-pulse" />
                  ))}
                </div>
              ) : leagues.length > 0 ? (
                leagues.slice(0, 7).map((league) => (
                  <motion.div
                    key={league.id}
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
                      {league.logo ? (
                        <img
                          src={league.logo}
                          alt={league.name}
                          className="w-8 h-8 object-cover rounded"
                        />
                      ) : (
                        <span className="text-2xl">⚽</span>
                      )}
                      <div>
                        <div className="font-bold text-sm">{league.name}</div>
                        <div className="text-xs text-gray-400">
                          {league.country?.name || (league.season ? `${league.season} season` : 'Football')}
                        </div>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-gray-400" />
                  </motion.div>
                ))
              ) : (
                <div className="text-center py-8 text-gray-400">
                  <p>{leaguesError ? 'Error loading leagues' : 'No leagues available'}</p>
                </div>
              )}
            </div>
          </div>

          {/* Live Scores - All Matches */}
          <div>
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold">Live Scores</h3>
              <div className="flex items-center gap-2 text-xs text-gray-400">
                {liveCount > 0 && (
                  <span className="inline-flex items-center gap-1 text-red-400 font-semibold">
                    <span className="w-1.5 h-1.5 bg-red-500 rounded-full animate-pulse" />
                    {liveCount} live
                  </span>
                )}
                <span>{matches.length} matches</span>
                {source === 'snapshot' ? (
                  <SnapshotBadge source={source} info={snapshot} />
                ) : (
                  source && (
                    <span
                      title={
                        source === 'relay'
                          ? 'Served by the Supabase relay because the app server cannot reach the sports API from this network'
                          : `Fetched by the app server${updatedAt ? ` at ${new Date(updatedAt).toLocaleTimeString()}` : ''}`
                      }
                      className={`px-2 py-0.5 rounded border ${
                        source === 'relay'
                          ? 'border-purple-500/40 text-purple-300 bg-purple-500/10'
                          : 'border-emerald-500/40 text-emerald-300 bg-emerald-500/10'
                      }`}
                    >
                      {source === 'relay' ? 'via relay' : 'direct'}
                    </span>
                  )
                )}
              </div>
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
                    role="link"
                    tabIndex={0}
                    onClick={() => navigate(`/match/${match.id}`)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') navigate(`/match/${match.id}`);
                    }}
                    className="bg-[#141d2f] rounded p-3 border border-[#1e2940] hover:border-[#00ff88] transition cursor-pointer"
                  >
                    <div className="flex items-center justify-between mb-2">
                      <div className="text-xs text-gray-400 uppercase font-semibold">{match.league || 'Football'}</div>
                      {match.date && <div className="text-xs text-gray-400">{match.date}</div>}
                    </div>
                    <div className="flex items-center justify-between mb-2 gap-2">
                      <div className="flex items-center flex-1 gap-1 min-w-0">
                        {match.homeTeamLogo ? (
                          <img src={match.homeTeamLogo} alt={match.homeTeam} className="w-4 h-4 object-cover rounded flex-shrink-0" />
                        ) : null}
                        <div className="text-xs font-bold truncate">{match.homeTeam}</div>
                      </div>
                      <span className="text-[#00ff88] font-bold flex-shrink-0">{match.homeScore}</span>
                      <span className="text-gray-400 text-xs flex-shrink-0">-</span>
                      <span className="text-[#00ff88] font-bold flex-shrink-0">{match.awayScore}</span>
                      <div className="flex items-center flex-1 justify-end gap-1 min-w-0">
                        <div className="text-xs font-bold truncate text-right">{match.awayTeam}</div>
                        {match.awayTeamLogo ? (
                          <img src={match.awayTeamLogo} alt={match.awayTeam} className="w-4 h-4 object-cover rounded flex-shrink-0" />
                        ) : null}
                      </div>
                    </div>
                    <div className="flex items-center justify-between text-xs text-gray-400">
                      <span>
                        {match.status === 'live' ? (
                          <span className="inline-flex items-center gap-1 text-red-400">
                            <span className="w-1.5 h-1.5 bg-red-500 rounded-full animate-pulse" />
                            LIVE {match.minute > 0 ? `${match.minute}'` : ''}
                          </span>
                        ) : match.status === 'halftime' ? (
                          <span className="text-yellow-400">HT</span>
                        ) : match.status === 'finished' ? (
                          <span>FT</span>
                        ) : match.status === 'upcoming' ? (
                          <span className="text-blue-400">{match.time || 'Scheduled'}</span>
                        ) : (
                          <span className="text-gray-400">{match.state}</span>
                        )}
                      </span>
                      <span className="truncate">{match.league}</span>
                    </div>
                  </motion.div>
                ))}
              </div>
            )}

            {!loading && matches.length === 0 && (
              <div className="text-center py-8 text-gray-400">
                {error ? (
                  <div className="bg-red-900/20 border border-red-800 rounded-lg p-4 text-red-200 text-left">
                    <p className="font-semibold">Live scores are temporarily unavailable</p>
                    <p className="text-sm mt-1 text-red-300/80">{error}</p>
                  </div>
                ) : (
                  <p>No matches scheduled today</p>
                )}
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
