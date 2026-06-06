import LiveScoreCard from '@/components/LiveScoreCard';
import MatchTimeline from '@/components/MatchTimeline';
import TopScorersWidget from '@/components/TopScorersWidget';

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
                    minute: 12,
                    type: "goal",
                    team: "Arsenal",
                    player: "Saka",
                  },
                  {
                    minute: 28,
                    type: "yellowCard",
                    team: "Chelsea",
                    player: "Enzo Fernandez",
                  },
                  {
                    minute: 60,
                    type: "substitution",
                    team: "Arsenal",
                    playerOut: "Martinelli",
                    playerIn: "Trossard",
                  },
                  {
                    minute: 72,
                    type: "goal",
                    team: "Arsenal",
                    player: "Odegaard",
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
