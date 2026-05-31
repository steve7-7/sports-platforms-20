import { motion } from "framer-motion";
import { Target, Star, Timer } from "lucide-react";
import StatBadge from "./StatBadge";

interface Player {
  id: number;
  name: string;
  team: string;
  photo: string;
  goals: number;
  assists: number;
  mpg: number;
  rating: number;
}

interface ScorerRowProps {
  player: Player;
  rank: number;
}

export default function ScorerRow({
  player,
  rank,
}: ScorerRowProps) {
  return (
    <motion.div
      initial={{ opacity: 0, x: -20 }}
      whileInView={{ opacity: 1, x: 0 }}
      viewport={{ once: true }}
      whileHover={{
        backgroundColor:
          "rgba(255,255,255,0.03)",
      }}
      className="
        flex
        items-center
        justify-between
        p-5
        border-b
        border-slate-800
        transition
      "
    >
      {/* Rank + Player */}
      <div className="flex items-center gap-4 flex-1 min-w-0">
        <div
          className="
          w-10
          h-10
          rounded-full
          bg-slate-800
          flex
          items-center
          justify-center
          font-bold
          text-cyan-400
          flex-shrink-0
        "
        >
          {rank}
        </div>

        <div className="text-2xl flex-shrink-0">
          {player.photo}
        </div>

        <div className="min-w-0">
          <h3 className="font-semibold text-sm">
            {player.name}
          </h3>

          <p className="text-slate-400 text-xs truncate">
            {player.team}
          </p>
        </div>
      </div>

      {/* Stats - Hidden on mobile */}
      <div className="hidden md:flex gap-8 flex-shrink-0">
        <StatBadge
          icon={<Target size={16} />}
          value={player.goals}
          label="Goals"
          color="text-yellow-400"
        />

        <StatBadge
          icon={<Star size={16} />}
          value={player.assists}
          label="Assists"
          color="text-green-400"
        />

        <StatBadge
          icon={<Timer size={16} />}
          value={player.mpg}
          label="M/G"
          color="text-cyan-400"
        />
      </div>

      {/* Mobile Stats */}
      <div className="md:hidden text-xs text-slate-400 flex-shrink-0">
        {player.goals}G {player.assists}A
      </div>

      {/* Rating */}
      <div
        className="
        bg-gradient-to-r
        from-cyan-500
        to-green-500
        text-black
        px-4
        py-2
        rounded-lg
        font-bold
        text-sm
        flex-shrink-0
        ml-4
      "
      >
        {player.rating}
      </div>
    </motion.div>
  );
}
