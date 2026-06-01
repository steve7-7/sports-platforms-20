import { motion } from "framer-motion";
import { Swiper, SwiperSlide } from "swiper/react";
import "swiper/css";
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

      <div className="relative">
        <Swiper
          spaceBetween={20}
          slidesPerView={1.2}
          breakpoints={{
            640: {
              slidesPerView: 1.5,
            },
            768: {
              slidesPerView: 2,
            },
            1024: {
              slidesPerView: 3,
            },
            1200: {
              slidesPerView: 4,
            },
          }}
          className="league-swiper"
        >
          {leagues.map((league) => (
            <SwiperSlide key={league.name}>
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
              >
                <LeagueCard
                  name={league.name}
                  country={league.country}
                  logo={league.logo}
                  season={league.season}
                  matches={league.matches}
                  liveMatches={league.liveMatches}
                />
              </motion.div>
            </SwiperSlide>
          ))}
        </Swiper>
      </div>
    </section>
  );
}
