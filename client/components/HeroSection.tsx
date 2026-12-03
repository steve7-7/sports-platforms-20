import { motion } from "framer-motion";
import {
  Activity,
  Trophy,
  Users,
  Zap,
  Play,
} from "lucide-react";
import { useLiveMatches } from "@/hooks/useLiveMatches";
import { Swiper, SwiperSlide } from "swiper/react";
import { Autoplay } from "swiper/modules";
import "swiper/css";

export default function HeroSection() {
  const { matches, loading, error, source } = useLiveMatches({
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
  });
  const featuredMatch = matches[0];

  return (
    <section className="relative overflow-hidden bg-[#020817] text-white">

      {/* Background Stadium */}
      <div
        className="absolute inset-0 bg-cover bg-center opacity-30"
        style={{
          backgroundImage:
            "url('https://images.unsplash.com/photo-1547347298-4074fc3086f0')",
        }}
      />

      {/* Overlay */}
      <div className="absolute inset-0 bg-gradient-to-b from-black/40 via-[#020817]/70 to-[#020817]" />

      <div className="relative max-w-7xl mx-auto px-6 py-16">
        <div className="grid lg:grid-cols-2 gap-10 items-center">

          {/* LEFT SIDE */}
          <motion.div
            initial={{
              opacity: 0,
              y: 30,
            }}
            animate={{
              opacity: 1,
              y: 0,
            }}
            transition={{
              duration: 0.8,
            }}
          >
            {/* Live Badge */}
            <div
              className="
              inline-flex
              items-center
              gap-2
              bg-red-500/10
              border
              border-red-500/20
              text-red-400
              px-4
              py-2
              rounded-full
              mb-6
            "
            >
              <span className="w-2 h-2 bg-red-500 rounded-full animate-pulse" />
              {matches.length} Matches Live Now
            </div>

            {/* Heading */}
            <h1 className="text-6xl lg:text-7xl font-black leading-tight">
              Every Score.
              <br />
              <span className="text-emerald-400">
                Every Moment.
              </span>
            </h1>

            <p className="text-slate-400 text-lg mt-6 max-w-xl">
              Real-time live scores, statistics,
              fixtures and results from leagues
              around the world.
            </p>

            {/* Buttons */}
            <div className="flex gap-4 mt-8">
              <button
                className="
                bg-emerald-500
                hover:bg-emerald-400
                text-black
                px-6
                py-4
                rounded-xl
                font-bold
              "
              >
                Live Scores
              </button>

              <button
                className="
                border
                border-slate-700
                px-6
                py-4
                rounded-xl
                font-semibold
              "
              >
                Upcoming Fixtures
              </button>
            </div>

            {/* Stats */}
            <div className="grid grid-cols-4 gap-4 mt-10">

              <StatCard
                icon={<Activity size={18} />}
                value="54"
                label="LIVE MATCHES"
              />

              <StatCard
                icon={<Zap size={18} />}
                value="12"
                label="SPORTS"
              />

              <StatCard
                icon={<Trophy size={18} />}
                value="98"
                label="LEAGUES"
              />

              <StatCard
                icon={<Users size={18} />}
                value="2.5M+"
                label="USERS"
              />
            </div>
          </motion.div>

          {/* RIGHT SIDE */}
          <motion.div
            initial={{
              opacity: 0,
              x: 40,
            }}
            animate={{
              opacity: 1,
              x: 0,
            }}
            transition={{
              duration: 0.8,
            }}
          >
            {loading ? (
              <div className="bg-slate-900/80 backdrop-blur-xl border border-slate-800 rounded-3xl p-8 shadow-2xl h-96 flex items-center justify-center">
                <div className="text-slate-400">Loading match data...</div>
              </div>
            ) : !featuredMatch ? (
              <div className="bg-slate-900/80 backdrop-blur-xl border border-slate-800 rounded-3xl p-8 shadow-2xl h-96 flex flex-col items-center justify-center text-center">
                <div className="text-slate-300 font-semibold mb-2">
                  {error ? 'Live scores are temporarily unavailable' : 'No live or upcoming matches today'}
                </div>
                <div className="text-slate-500 text-sm max-w-sm">
                  {error || 'Check back when the next fixtures kick off.'}
                </div>
              </div>
            ) : (
              <div
                className="
                bg-slate-900/80
                backdrop-blur-xl
                border
                border-slate-800
                rounded-3xl
                p-8
                shadow-2xl
              "
              >
                <div className="flex justify-between items-center mb-8">
                  <span className="text-slate-400">
                    {featuredMatch.league || 'Football'}
                  </span>

                  {featuredMatch.status === 'live' || featuredMatch.status === 'halftime' ? (
                    <div className="flex items-center gap-2 text-red-400">
                      <span className="w-2 h-2 bg-red-500 rounded-full animate-pulse" />
                      {featuredMatch.status === 'halftime' ? 'HALF TIME' : 'LIVE'}
                      {featuredMatch.minute > 0 && (
                        <span className="text-emerald-400">{featuredMatch.minute}'</span>
                      )}
                    </div>
                  ) : (
                    <span className="text-slate-400 text-sm">
                      {featuredMatch.status === 'upcoming'
                        ? `Kick-off ${featuredMatch.time || featuredMatch.date || 'soon'}`
                        : featuredMatch.state}
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-3 items-center">

                  <div className="text-center">
                    {featuredMatch.homeTeamLogo ? (
                      <img
                        src={featuredMatch.homeTeamLogo}
                        alt={featuredMatch.homeTeam}
                        className="w-20 h-20 mx-auto object-contain"
                      />
                    ) : (
                      <div className="text-5xl mb-2">⚽</div>
                    )}

                    <h3 className="mt-4 font-bold">
                      {featuredMatch.homeTeam}
                    </h3>
                  </div>

                  <div className="text-center">
                    <div className="text-6xl font-black">
                      {featuredMatch.homeScore} - {featuredMatch.awayScore}
                    </div>

                    <div className="text-slate-400 mt-2">
                      {featuredMatch.status === 'live' ? 'LIVE' : 'FT'}
                    </div>
                  </div>

                  <div className="text-center">
                    {featuredMatch.awayTeamLogo ? (
                      <img
                        src={featuredMatch.awayTeamLogo}
                        alt={featuredMatch.awayTeam}
                        className="w-20 h-20 mx-auto object-contain"
                      />
                    ) : (
                      <div className="text-5xl mb-2">⚽</div>
                    )}

                    <h3 className="mt-4 font-bold">
                      {featuredMatch.awayTeam}
                    </h3>
                  </div>
                </div>

                <div className="mt-8 space-y-2 text-sm text-slate-300">
                  <p>{featuredMatch.state || 'Match in progress'}</p>
                  {featuredMatch.date && (
                    <p>
                      Kick-off {featuredMatch.date} {featuredMatch.time}
                    </p>
                  )}
                </div>

                <button
                  className="
                  mt-8
                  w-full
                  bg-gradient-to-r
                  from-emerald-500
                  to-cyan-500
                  py-4
                  rounded-xl
                  font-bold
                  flex
                  justify-center
                  items-center
                  gap-3
                  hover:from-emerald-400
                  hover:to-cyan-400
                  transition
                "
                >
                  <Play size={18} />
                  Watch Live
                </button>
              </div>
            )}
          </motion.div>

        </div>

        {/* Live Ticker */}
        <div className="mt-12">
          <Swiper
            modules={[Autoplay]}
            autoplay={{
              delay: 3000,
              disableOnInteraction: false,
            }}
            spaceBetween={16}
            slidesPerView={1.2}
            breakpoints={{
              640: {
                slidesPerView: 2,
              },
              1024: {
                slidesPerView: 5,
              },
            }}
            className="live-ticker-swiper"
          >
            {matches.map((match) => (
              <SwiperSlide key={match.id}>
                <div
                  className="
                  bg-slate-900
                  border
                  border-slate-800
                  rounded-xl
                  p-4
                  text-center
                  font-semibold
                  hover:border-slate-700
                  transition
                  h-24
                  flex
                  flex-col
                  justify-center
                "
                >
                  <div className="flex items-center justify-center gap-2 mb-2">
                    {match.homeTeamLogo ? (
                      <img
                        src={match.homeTeamLogo}
                        alt={match.homeTeam}
                        className="w-6 h-6 object-contain"
                      />
                    ) : (
                      <span className="text-lg">⚽</span>
                    )}
                    <span className="text-sm text-slate-300">{match.homeScore}-{match.awayScore}</span>
                    {match.awayTeamLogo ? (
                      <img
                        src={match.awayTeamLogo}
                        alt={match.awayTeam}
                        className="w-6 h-6 object-contain"
                      />
                    ) : (
                      <span className="text-lg">⚽</span>
                    )}
                  </div>
                  <div className="text-xs text-slate-400">{match.minute}'</div>
                </div>
              </SwiperSlide>
            ))}
          </Swiper>
        </div>

      </div>
    </section>
  );
}

function StatCard({
  icon,
  value,
  label,
}: {
  icon: React.ReactNode;
  value: string;
  label: string;
}) {
  return (
    <div
      className="
      bg-slate-900/70
      border
      border-slate-800
      rounded-2xl
      p-4
    "
    >
      <div className="text-emerald-400 mb-2">
        {icon}
      </div>

      <div className="font-bold text-xl">
        {value}
      </div>

      <div className="text-xs text-slate-500">
        {label}
      </div>
    </div>
  );
}
