import { motion } from "framer-motion";
import { useNavigate } from "react-router-dom";
import { useState } from "react";
import FavoriteButton from "./FavoriteButton";
import MatchStatsPreview from "./MatchStatsPreview";

interface LiveScoreCardProps {
  id?: string;
  homeTeam: string;
  awayTeam: string;
  homeLogo?: string;
  awayLogo?: string;
  homeTeamLogo?: string;
  awayTeamLogo?: string;
  homeScore: number;
  awayScore: number;
  minute: number;
  possessionHome: number;
  possessionAway: number;
  shotsHome: number;
  shotsAway: number;
}

export default function LiveScoreCard({
  id = "1",
  homeTeam,
  awayTeam,
  homeLogo,
  awayLogo,
  homeTeamLogo,
  awayTeamLogo,
  homeScore,
  awayScore,
  minute,
  possessionHome,
  possessionAway,
  shotsHome,
  shotsAway,
}: LiveScoreCardProps) {
  const navigate = useNavigate();
  const [showStats, setShowStats] = useState(false);

  const homeLogoUrl = homeTeamLogo || homeLogo;
  const awayLogoUrl = awayTeamLogo || awayLogo;

  return (
    <motion.div
      whileHover={{
        y: -8,
        scale: 1.02,
      }}
      transition={{
        type: "spring",
        stiffness: 300,
      }}
      className="bg-[#141d2f] border border-[#1e2940] rounded-xl p-6 shadow-xl overflow-hidden"
    >
      {/* HEADER */}
      <div className="flex justify-between items-center mb-6">
        <div className="flex items-center gap-2">
          <motion.div
            animate={{
              scale: [1, 1.4, 1],
              opacity: [1, 0.5, 1],
            }}
            transition={{
              duration: 1.5,
              repeat: Infinity,
            }}
            className="w-3 h-3 rounded-full bg-red-500"
          />

          <span className="text-red-400 font-semibold">
            LIVE
          </span>
        </div>

        <span className="text-gray-400">
          {minute}'
        </span>

        <FavoriteButton matchId={id} />
      </div>

      {/* TEAMS */}
      <div className="flex items-center justify-between">
        <div className="text-center">
          <div className="w-16 h-16 mx-auto mb-2 flex items-center justify-center text-3xl bg-[#0a1128] rounded-lg overflow-hidden">
            {homeLogoUrl ? (
              <img src={homeLogoUrl} alt={homeTeam} className="w-full h-full object-cover" />
            ) : (
              homeLogo || '⚽'
            )}
          </div>

          <p className="mt-2 font-semibold text-sm">
            {homeTeam}
          </p>
        </div>

        <div className="text-center">
          <h2 className="text-5xl font-black text-[#00ff88]">
            {homeScore} - {awayScore}
          </h2>

          <p className="text-gray-400 mt-2 text-xs">
            Live Match
          </p>
        </div>

        <div className="text-center">
          <div className="w-16 h-16 mx-auto mb-2 flex items-center justify-center text-3xl bg-[#0a1128] rounded-lg overflow-hidden">
            {awayLogoUrl ? (
              <img src={awayLogoUrl} alt={awayTeam} className="w-full h-full object-cover" />
            ) : (
              awayLogo || '⚽'
            )}
          </div>

          <p className="mt-2 font-semibold text-sm">
            {awayTeam}
          </p>
        </div>
      </div>

      {/* STATS */}
      {showStats && (
        <MatchStatsPreview
          possessionHome={possessionHome}
          possessionAway={possessionAway}
          shotsHome={shotsHome}
          shotsAway={shotsAway}
        />
      )}

      {/* ACTIONS */}
      <div className="mt-8 flex gap-3">
        <button
          onClick={() => navigate(`/match/${id}`)}
          className="flex-1 bg-[#00ff88] hover:bg-[#00e67e] text-black py-3 rounded-lg font-semibold transition"
        >
          Match Center
        </button>

        <button
          onClick={() => setShowStats(!showStats)}
          className="flex-1 border border-[#1e2940] hover:bg-[#0a1128] py-3 rounded-lg transition"
        >
          {showStats ? 'Hide' : 'Show'} Stats
        </button>
      </div>
    </motion.div>
  );
}
