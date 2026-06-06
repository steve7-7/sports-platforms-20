import { useParams, useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { ArrowLeft } from "lucide-react";
import MatchTimeline from "@/components/MatchTimeline";

interface Match {
  id: string;
  homeTeam: string;
  awayTeam: string;
  homeLogo: string;
  awayLogo: string;
  homeScore: number;
  awayScore: number;
  minute: number;
  status: "LIVE" | "FINISHED" | "SCHEDULED";
  possessionHome: number;
  possessionAway: number;
  shotsHome: number;
  shotsAway: number;
  shotsOnTargetHome: number;
  shotsOnTargetAway: number;
  cornersHome: number;
  cornersAway: number;
  foulsHome: number;
  foulsAway: number;
  events: Array<{
    minute: number;
    type:
      | "goal"
      | "ownGoal"
      | "penalty"
      | "missedPenalty"
      | "yellowCard"
      | "redCard"
      | "substitution"
      | "varGoalConfirmed"
      | "varGoalCancelled"
      | "varPenalty"
      | "varPenaltyCancelled"
      | "varGoalCancelledOffside";
    team: string;
    player?: string;
    playerOut?: string;
    playerIn?: string;
    assist?: string;
    reason?: string;
  }>;
}

const mockMatches: Record<string, Match> = {
  "1": {
    id: "1",
    homeTeam: "Arsenal",
    awayTeam: "Chelsea",
    homeLogo: "🔴",
    awayLogo: "🔵",
    homeScore: 2,
    awayScore: 1,
    minute: 77,
    status: "LIVE",
    possessionHome: 62,
    possessionAway: 38,
    shotsHome: 12,
    shotsAway: 8,
    shotsOnTargetHome: 5,
    shotsOnTargetAway: 3,
    cornersHome: 6,
    cornersAway: 3,
    foulsHome: 8,
    foulsAway: 12,
    events: [
      {
        minute: 12,
        type: "goal",
        team: "Arsenal",
        player: "Saka",
        assist: "Rice",
      },
      {
        minute: 28,
        type: "yellowCard",
        team: "Chelsea",
        player: "Enzo Fernandez",
      },
      {
        minute: 45,
        type: "goal",
        team: "Chelsea",
        player: "Sterling",
      },
      {
        minute: 48,
        type: "varGoalConfirmed",
        team: "Chelsea",
        player: "Sterling",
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
    ],
  },
};

export default function MatchDetail() {
  const { matchId = "1" } = useParams();
  const navigate = useNavigate();
  const match = mockMatches[matchId];

  if (!match) {
    return (
      <div className="min-h-screen bg-[#0a1128] text-white flex items-center justify-center">
        <div className="text-center">
          <h1 className="text-2xl font-bold mb-4">
            Match not found
          </h1>
          <button
            onClick={() => navigate("/")}
            className="bg-[#00ff88] hover:bg-[#00e67e] text-black px-6 py-2 rounded-lg font-semibold"
          >
            Go back home
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#0a1128] text-white pb-12">
      {/* Header */}
      <div className="bg-gradient-to-b from-[#141d2f] to-[#0a1128] border-b border-[#1e2940]">
        <div className="max-w-6xl mx-auto px-4 py-8">
          <button
            onClick={() => navigate("/")}
            className="flex items-center gap-2 text-[#00ff88] hover:text-[#00e67e] mb-6 transition"
          >
            <ArrowLeft size={20} />
            Back
          </button>

          {/* Match Header */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="text-center"
          >
            <div className="flex items-center justify-between mb-8">
              {/* Home Team */}
              <div className="flex-1">
                <div className="text-5xl mb-3">{match.homeLogo}</div>
                <h1 className="text-2xl font-bold">
                  {match.homeTeam}
                </h1>
              </div>

              {/* Score */}
              <div className="px-8">
                <div className="text-6xl font-black text-[#00ff88] mb-2">
                  {match.homeScore} - {match.awayScore}
                </div>
                <div className="flex items-center justify-center gap-2">
                  {match.status === "LIVE" && (
                    <>
                      <motion.div
                        animate={{
                          scale: [1, 1.4, 1],
                          opacity: [1, 0.5, 1],
                        }}
                        transition={{
                          duration: 1.5,
                          repeat: Infinity,
                        }}
                        className="w-2 h-2 rounded-full bg-red-500"
                      />
                      <span className="text-red-400 font-semibold">
                        LIVE {match.minute}'
                      </span>
                    </>
                  )}
                  {match.status === "FINISHED" && (
                    <span className="text-gray-400">
                      Final Score
                    </span>
                  )}
                </div>
              </div>

              {/* Away Team */}
              <div className="flex-1">
                <div className="text-5xl mb-3">{match.awayLogo}</div>
                <h1 className="text-2xl font-bold">
                  {match.awayTeam}
                </h1>
              </div>
            </div>
          </motion.div>
        </div>
      </div>

      {/* Main Content */}
      <div className="max-w-6xl mx-auto px-4 py-12">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Timeline - Full width on mobile */}
          <div className="lg:col-span-2">
            <MatchTimeline events={match.events} />
          </div>

          {/* Stats Sidebar */}
          <motion.div
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            className="space-y-6"
          >
            {/* Stats */}
            <div className="bg-slate-900/50 rounded-2xl p-6 border border-slate-800">
              <h3 className="text-xl font-bold mb-6">
                Match Stats
              </h3>

              {/* Possession */}
              <div className="mb-6">
                <div className="flex justify-between text-sm mb-2 text-gray-400">
                  <span>{match.possessionHome}%</span>
                  <span>Possession</span>
                  <span>{match.possessionAway}%</span>
                </div>
                <div className="h-2 bg-[#0a1128] rounded-full overflow-hidden">
                  <div
                    className="h-full bg-cyan-500"
                    style={{
                      width: `${match.possessionHome}%`,
                    }}
                  />
                </div>
              </div>

              {/* Shots */}
              <div className="mb-6">
                <div className="flex justify-between text-sm mb-2 text-gray-400">
                  <span>{match.shotsHome}</span>
                  <span>Shots</span>
                  <span>{match.shotsAway}</span>
                </div>
                <div className="h-2 bg-[#0a1128] rounded-full overflow-hidden">
                  <div
                    className="h-full bg-green-500"
                    style={{
                      width: `${
                        (match.shotsHome /
                          (match.shotsHome + match.shotsAway)) *
                        100
                      }%`,
                    }}
                  />
                </div>
              </div>

              {/* Shots on Target */}
              <div className="mb-6">
                <div className="flex justify-between text-sm mb-2 text-gray-400">
                  <span>{match.shotsOnTargetHome}</span>
                  <span>Shots on Target</span>
                  <span>{match.shotsOnTargetAway}</span>
                </div>
                <div className="h-2 bg-[#0a1128] rounded-full overflow-hidden">
                  <div
                    className="h-full bg-yellow-500"
                    style={{
                      width: `${
                        (match.shotsOnTargetHome /
                          (match.shotsOnTargetHome +
                            match.shotsOnTargetAway)) *
                        100
                      }%`,
                    }}
                  />
                </div>
              </div>

              {/* Corners */}
              <div className="mb-6">
                <div className="flex justify-between text-sm mb-2 text-gray-400">
                  <span>{match.cornersHome}</span>
                  <span>Corners</span>
                  <span>{match.cornersAway}</span>
                </div>
                <div className="h-2 bg-[#0a1128] rounded-full overflow-hidden">
                  <div
                    className="h-full bg-orange-500"
                    style={{
                      width: `${
                        (match.cornersHome /
                          (match.cornersHome + match.cornersAway)) *
                        100
                      }%`,
                    }}
                  />
                </div>
              </div>

              {/* Fouls */}
              <div>
                <div className="flex justify-between text-sm mb-2 text-gray-400">
                  <span>{match.foulsHome}</span>
                  <span>Fouls</span>
                  <span>{match.foulsAway}</span>
                </div>
                <div className="h-2 bg-[#0a1128] rounded-full overflow-hidden">
                  <div
                    className="h-full bg-red-500"
                    style={{
                      width: `${
                        (match.foulsHome /
                          (match.foulsHome + match.foulsAway)) *
                        100
                      }%`,
                    }}
                  />
                </div>
              </div>
            </div>
          </motion.div>
        </div>
      </div>
    </div>
  );
}
