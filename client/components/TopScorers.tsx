import { motion } from "framer-motion";
import { Trophy, Target, Star, Timer } from "lucide-react";

interface TopScorer {
  id: number;
  name: string;
  team: string;
  photo: string;
  goals: number;
  assists: number;
  mpg: number;
  rating: number;
}

const topScorers: TopScorer[] = [
  {
    id: 1,
    name: "Erling Haaland",
    team: "Manchester City",
    photo: "⚽",
    goals: 31,
    assists: 8,
    mpg: 92,
    rating: 8.4,
  },
  {
    id: 2,
    name: "Harry Kane",
    team: "Bayern Munich",
    photo: "⚽",
    goals: 28,
    assists: 7,
    mpg: 97,
    rating: 8.2,
  },
  {
    id: 3,
    name: "Kylian Mbappe",
    team: "Real Madrid",
    photo: "⚽",
    goals: 26,
    assists: 11,
    mpg: 104,
    rating: 8.1,
  },
  {
    id: 4,
    name: "Mohamed Salah",
    team: "Liverpool",
    photo: "⚽",
    goals: 24,
    assists: 13,
    mpg: 89,
    rating: 8.0,
  },
];

const container = {
  hidden: { opacity: 0 },
  show: {
    opacity: 1,
    transition: {
      staggerChildren: 0.1,
    },
  },
};

const item = {
  hidden: { opacity: 0, y: 20 },
  show: { opacity: 1, y: 0 },
};

export default function TopScorers() {
  return (
    <section className="max-w-7xl mx-auto px-4 py-16">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true }}
        className="mb-12"
      >
        <h2 className="text-4xl font-black mb-3">
          Top Scorers
        </h2>
        <p className="text-slate-400">
          Leading goal scorers across all major leagues
        </p>
      </motion.div>

      <motion.div
        variants={container}
        initial="hidden"
        whileInView="show"
        viewport={{ once: true }}
        className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-6"
      >
        {topScorers.map((scorer, index) => (
          <motion.div key={scorer.id} variants={item}>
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
                overflow-hidden
                group
                hover:border-cyan-500/50
                transition
              "
            >
              {/* Player Photo */}
              <div className="relative h-32 bg-gradient-to-br from-cyan-500/20 to-green-500/20 flex items-center justify-center overflow-hidden">
                <div className="text-6xl">{scorer.photo}</div>
                
                {/* Rank Badge */}
                <div className="absolute top-3 left-3 w-10 h-10 bg-gradient-to-r from-cyan-500 to-green-500 rounded-full flex items-center justify-center font-bold text-black text-lg">
                  {index + 1}
                </div>
              </div>

              {/* Player Info */}
              <div className="p-6">
                <h3 className="text-lg font-bold mb-1">
                  {scorer.name}
                </h3>
                <p className="text-sm text-slate-400 mb-4">
                  {scorer.team}
                </p>

                {/* Stats Grid */}
                <div className="grid grid-cols-2 gap-4 mb-4">
                  <div className="bg-slate-800/50 rounded-lg p-3">
                    <div className="flex items-center gap-1 mb-1">
                      <Trophy size={14} className="text-yellow-400" />
                      <span className="text-xs text-slate-400">Goals</span>
                    </div>
                    <p className="text-xl font-bold text-yellow-400">
                      {scorer.goals}
                    </p>
                  </div>

                  <div className="bg-slate-800/50 rounded-lg p-3">
                    <div className="flex items-center gap-1 mb-1">
                      <Target size={14} className="text-green-400" />
                      <span className="text-xs text-slate-400">Assists</span>
                    </div>
                    <p className="text-xl font-bold text-green-400">
                      {scorer.assists}
                    </p>
                  </div>

                  <div className="bg-slate-800/50 rounded-lg p-3">
                    <div className="flex items-center gap-1 mb-1">
                      <Timer size={14} className="text-cyan-400" />
                      <span className="text-xs text-slate-400">Min/Goal</span>
                    </div>
                    <p className="text-lg font-bold text-cyan-400">
                      {scorer.mpg}
                    </p>
                  </div>

                  <div className="bg-slate-800/50 rounded-lg p-3">
                    <div className="flex items-center gap-1 mb-1">
                      <Star size={14} className="text-orange-400" />
                      <span className="text-xs text-slate-400">Rating</span>
                    </div>
                    <p className="text-lg font-bold text-orange-400">
                      {scorer.rating}
                    </p>
                  </div>
                </div>

                {/* Button */}
                <button className="w-full bg-gradient-to-r from-cyan-500 to-green-500 hover:from-cyan-400 hover:to-green-400 text-black py-2 rounded-lg font-semibold text-sm transition">
                  View Profile
                </button>
              </div>
            </motion.div>
          </motion.div>
        ))}
      </motion.div>
    </section>
  );
}
