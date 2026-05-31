import { motion } from "framer-motion";
import { Trophy } from "lucide-react";
import ScorerRow from "./ScorerRow";

interface TopScorerPlayer {
  id: number;
  name: string;
  team: string;
  photo: string;
  goals: number;
  assists: number;
  mpg: number;
  rating: number;
}

const topScorers: TopScorerPlayer[] = [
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
  {
    id: 5,
    name: "Cristiano Ronaldo",
    team: "Al Nassr",
    photo: "⚽",
    goals: 22,
    assists: 5,
    mpg: 110,
    rating: 7.8,
  },
];

export default function TopScorersWidget() {
  return (
    <section
      className="
      bg-slate-900/50
      rounded-3xl
      border
      border-slate-800
      overflow-hidden
    "
    >
      {/* Header */}
      <motion.div
        initial={{ opacity: 0, y: -20 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true }}
        className="
        flex
        justify-between
        items-center
        p-6
        border-b
        border-slate-800
      "
      >
        <div className="flex items-center gap-3">
          <Trophy className="text-yellow-400" size={24} />

          <h2 className="text-2xl font-bold">
            Top Scorers
          </h2>
        </div>

        <button className="text-cyan-400 hover:text-cyan-300 transition text-sm font-semibold">
          View All
        </button>
      </motion.div>

      {/* League Selector */}
      <div className="px-6 py-4 border-b border-slate-800">
        <select
          className="
          w-full
          bg-slate-800
          rounded-lg
          px-4
          py-2
          text-sm
          text-white
          border
          border-slate-700
          hover:border-slate-600
          focus:border-cyan-500
          focus:outline-none
          transition
        "
        >
          <option>Premier League</option>
          <option>La Liga</option>
          <option>Serie A</option>
          <option>Bundesliga</option>
          <option>Ligue 1</option>
          <option>Champions League</option>
        </select>
      </div>

      {/* Players */}
      <div>
        {topScorers.map((player, index) => (
          <ScorerRow
            key={player.id}
            player={player}
            rank={index + 1}
          />
        ))}
      </div>
    </section>
  );
}
