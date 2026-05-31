import { motion } from "framer-motion";
import {
  Trophy,
  Calendar,
  Activity,
  ChevronRight,
} from "lucide-react";

interface LeagueCardProps {
  name: string;
  logo: string;
  country: string;
  season: string;
  matches: number;
  liveMatches: number;
}

export default function LeagueCard({
  name,
  logo,
  country,
  season,
  matches,
  liveMatches,
}: LeagueCardProps) {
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
      className="
        bg-slate-900/50
        border
        border-slate-800
        rounded-3xl
        p-6
        overflow-hidden
        relative
        cursor-pointer
        group
        hover:border-cyan-500/50
        transition
      "
    >
      {/* Glow Effect */}
      <div
        className="
        absolute
        -top-20
        -right-20
        w-40
        h-40
        bg-cyan-500/10
        blur-3xl
        rounded-full
        group-hover:bg-cyan-500/20
        transition
      "
      />

      {/* Header */}
      <div className="flex items-center gap-4 relative z-10">
        <div className="w-16 h-16 flex items-center justify-center text-4xl bg-slate-800/50 rounded-2xl">
          {logo}
        </div>

        <div>
          <h3 className="text-xl font-bold">
            {name}
          </h3>

          <p className="text-slate-400 text-sm">
            {country}
          </p>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-3 gap-4 mt-8 relative z-10">
        <div className="text-center">
          <Trophy
            className="mx-auto text-cyan-400"
            size={20}
          />
          <p className="text-xs text-slate-400 mt-2">
            Season
          </p>
          <p className="font-bold text-sm">
            {season}
          </p>
        </div>

        <div className="text-center">
          <Calendar
            className="mx-auto text-green-400"
            size={20}
          />
          <p className="text-xs text-slate-400 mt-2">
            Matches
          </p>
          <p className="font-bold text-sm">
            {matches}
          </p>
        </div>

        <div className="text-center">
          <Activity
            className="mx-auto text-red-400"
            size={20}
          />
          <p className="text-xs text-slate-400 mt-2">
            Live
          </p>
          <p className="font-bold text-sm">
            {liveMatches}
          </p>
        </div>
      </div>

      {/* Footer */}
      <button
        className="
        mt-8
        w-full
        bg-gradient-to-r
        from-cyan-500
        to-green-500
        hover:from-cyan-400
        hover:to-green-400
        py-3
        rounded-xl
        font-semibold
        text-black
        flex
        justify-center
        items-center
        gap-2
        transition
        relative
        z-10
      "
      >
        Explore League
        <ChevronRight size={18} />
      </button>
    </motion.div>
  );
}
