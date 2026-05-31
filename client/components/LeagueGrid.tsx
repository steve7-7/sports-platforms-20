import { motion } from "framer-motion";
import LeagueCard from "./LeagueCard";

interface League {
  name: string;
  country: string;
  logo: string;
  season: string;
  matches: number;
  liveMatches: number;
}

const leagues: League[] = [
  {
    name: "Premier League",
    country: "England",
    logo: "⚽",
    season: "2026",
    matches: 380,
    liveMatches: 6,
  },
  {
    name: "La Liga",
    country: "Spain",
    logo: "🔴",
    season: "2026",
    matches: 380,
    liveMatches: 4,
  },
  {
    name: "Serie A",
    country: "Italy",
    logo: "🔵",
    season: "2026",
    matches: 380,
    liveMatches: 3,
  },
  {
    name: "Bundesliga",
    country: "Germany",
    logo: "⚪",
    season: "2026",
    matches: 306,
    liveMatches: 2,
  },
  {
    name: "Ligue 1",
    country: "France",
    logo: "🇫🇷",
    season: "2026",
    matches: 380,
    liveMatches: 5,
  },
  {
    name: "UEFA Champions League",
    country: "Europe",
    logo: "🏆",
    season: "2026",
    matches: 125,
    liveMatches: 8,
  },
  {
    name: "NBA",
    country: "USA",
    logo: "🏀",
    season: "2026",
    matches: 1230,
    liveMatches: 12,
  },
  {
    name: "MLB",
    country: "USA",
    logo: "⚾",
    season: "2026",
    matches: 2430,
    liveMatches: 15,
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

export default function LeagueGrid() {
  return (
    <section className="max-w-7xl mx-auto px-4 py-16">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true }}
        className="mb-12"
      >
        <h2 className="text-4xl font-black mb-3">
          Popular Leagues
        </h2>
        <p className="text-slate-400">
          Follow your favorite leagues and stay updated with live scores
        </p>
      </motion.div>

      <motion.div
        variants={container}
        initial="hidden"
        whileInView="show"
        viewport={{ once: true }}
        className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-6"
      >
        {leagues.map((league) => (
          <motion.div key={league.name} variants={item}>
            <LeagueCard
              name={league.name}
              country={league.country}
              logo={league.logo}
              season={league.season}
              matches={league.matches}
              liveMatches={league.liveMatches}
            />
          </motion.div>
        ))}
      </motion.div>
    </section>
  );
}
