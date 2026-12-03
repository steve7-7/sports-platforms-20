import LiveScoreCard from '@/components/LiveScoreCard';
import MatchTimeline from '@/components/MatchTimeline';
import TopScorersWidget from '@/components/TopScorersWidget';
import { motion } from 'framer-motion';

export default function Dashboard() {
  return (
    <div className="min-h-screen bg-[#0a1128] text-white">
      {/* Header */}
      <header className="bg-[#0f172e] border-b border-[#1e2940] py-6">
        <div className="max-w-7xl mx-auto px-4">
          <h1 className="text-4xl font-black mb-2">Live Matches</h1>
          <p className="text-gray-400">Real-time football scores from all major leagues</p>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 py-12">
        {/* Featured Match */}
        <motion.div
          animate={{
            y: [0, -10, 0],
          }}
          transition={{
            duration: 4,
            repeat: Infinity,
            ease: "easeInOut",
          }}
          className="rounded-3xl bg-slate-900 p-8 mb-12 border border-slate-800 shadow-2xl"
        >
          <div className="text-center mb-6">
            <p className="text-slate-400 text-sm uppercase tracking-widest mb-2">Featured Match</p>
            <h2 className="text-3xl font-black mb-4">Arsenal vs Chelsea</h2>
            <div className="inline-block bg-red-500/10 border border-red-500/20 text-red-400 px-4 py-2 rounded-full text-sm font-semibold">
              <span className="w-2 h-2 bg-red-500 rounded-full inline-block mr-2 animate-pulse" />
              LIVE - 72'
            </div>
          </div>

          <div className="grid grid-cols-3 items-center mb-8 gap-4">
            <div className="text-center">
              <p className="text-5xl mb-2">🔴</p>
              <p className="font-bold">Arsenal</p>
            </div>
            <div className="text-center">
              <p className="text-6xl font-black text-emerald-400">2 - 1</p>
              <p className="text-slate-400 mt-2">HT 1-0</p>
            </div>
            <div className="text-center">
              <p className="text-5xl mb-2">🔵</p>
              <p className="font-bold">Chelsea</p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4 mb-8">
            <div className="bg-slate-800/50 rounded-lg p-4">
              <p className="text-slate-400 text-xs uppercase mb-2">Possession</p>
              <p className="text-2xl font-bold">58% - 42%</p>
            </div>
            <div className="bg-slate-800/50 rounded-lg p-4">
              <p className="text-slate-400 text-xs uppercase mb-2">Shots</p>
              <p className="text-2xl font-bold">15 - 8</p>
            </div>
          </div>

          <div className="flex gap-4">
            <button className="flex-1 bg-emerald-500 hover:bg-emerald-400 text-black py-3 rounded-lg font-bold transition">
              Match Center
            </button>
            <button className="flex-1 border border-slate-700 hover:border-slate-500 py-3 rounded-lg font-bold transition">
              Show Stats
            </button>
          </div>
        </motion.div>
        <div className="grid lg:grid-cols-3 gap-6 mb-12">
          <div className="lg:col-span-2">
            <div className="grid gap-6">
              <LiveScoreCard
                homeTeam="Arsenal"
                awayTeam="Chelsea"
                homeLogo="🔴"
                awayLogo="🔵"
                homeScore={2}
                awayScore={1}
                minute={72}
                possessionHome={58}
                possessionAway={42}
                shotsHome={15}
                shotsAway={8}
              />

              <MatchTimeline
                events={[
                  {
                    id: 'demo-12-goal',
                    rawType: 'Goal',
                    type: 'goal',
                    side: 'home',
                    teamName: 'Arsenal',
                    minute: 12,
                    addedTime: 0,
                    clock: '12',
                    firstHalf: true,
                    player: 'Saka',
                    assist: 'Odegaard',
                    description: 'Goal — Saka (assist: Odegaard)',
                  },
                  {
                    id: 'demo-28-yellow',
                    rawType: 'Yellow Card',
                    type: 'yellowCard',
                    side: 'away',
                    teamName: 'Chelsea',
                    minute: 28,
                    addedTime: 0,
                    clock: '28',
                    firstHalf: true,
                    player: 'Enzo Fernandez',
                    description: 'Yellow card — Enzo Fernandez',
                  },
                  {
                    id: 'demo-60-sub',
                    rawType: 'Substitution',
                    type: 'substitution',
                    side: 'home',
                    teamName: 'Arsenal',
                    minute: 60,
                    addedTime: 0,
                    clock: '60',
                    firstHalf: false,
                    playerIn: 'Trossard',
                    playerOut: 'Martinelli',
                    description: 'Substitution: Trossard on, Martinelli off',
                  },
                  {
                    id: 'demo-72-goal',
                    rawType: 'Goal',
                    type: 'goal',
                    side: 'home',
                    teamName: 'Arsenal',
                    minute: 72,
                    addedTime: 0,
                    clock: '72',
                    firstHalf: false,
                    player: 'Odegaard',
                    description: 'Goal — Odegaard',
                  },
                ]}
              />
            </div>
          </div>

          <div className="space-y-6">
            <LiveScoreCard
              homeTeam="Real Madrid"
              awayTeam="Barcelona"
              homeLogo="⚪"
              awayLogo="🔵"
              homeScore={3}
              awayScore={2}
              minute={84}
              possessionHome={48}
              possessionAway={52}
              shotsHome={11}
              shotsAway={13}
            />

            <LiveScoreCard
              homeTeam="Manchester City"
              awayTeam="Liverpool"
              homeLogo="🔵"
              awayLogo="🔴"
              homeScore={1}
              awayScore={0}
              minute={45}
              possessionHome={62}
              possessionAway={38}
              shotsHome={12}
              shotsAway={5}
            />
          </div>
        </div>

        <div className="grid lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-6">
            <LiveScoreCard
              homeTeam="Bayern Munich"
              awayTeam="Borussia Dortmund"
              homeLogo="⚪"
              awayLogo="🟡"
              homeScore={2}
              awayScore={2}
              minute={67}
              possessionHome={55}
              possessionAway={45}
              shotsHome={9}
              shotsAway={10}
            />

            <LiveScoreCard
              homeTeam="Paris Saint-Germain"
              awayTeam="Monaco"
              homeLogo="🔴"
              awayLogo="⚪"
              homeScore={4}
              awayScore={1}
              minute={90}
              possessionHome={65}
              possessionAway={35}
              shotsHome={18}
              shotsAway={6}
            />
          </div>

          <div>
            <TopScorersWidget />
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="bg-[#0f172e] border-t border-[#1e2940] py-8 mt-12">
        <div className="max-w-7xl mx-auto px-4 text-center text-sm text-gray-500">
          <p>Made with ❤️ for sports fans</p>
        </div>
      </footer>
    </div>
  );
}
