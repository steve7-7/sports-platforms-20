import { motion } from "framer-motion";
import {
  Activity,
  Trophy,
  Users,
  Zap,
  Play,
} from "lucide-react";

export default function HeroSection() {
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

        {/* Sports Navigation */}
        <div className="flex flex-wrap gap-6 mb-12 text-sm text-slate-300">
          <button className="text-emerald-400 border-b-2 border-emerald-400 pb-2">
            Football
          </button>

          <button>Basketball</button>
          <button>Tennis</button>
          <button>Baseball</button>
          <button>Ice Hockey</button>
          <button>Rugby</button>
          <button>Esports</button>
        </div>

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
              54 Matches Live Now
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
                  UEFA Champions League
                </span>

                <div className="flex items-center gap-2 text-red-400">
                  <span className="w-2 h-2 bg-red-500 rounded-full animate-pulse" />
                  LIVE
                  <span className="text-emerald-400">
                    72'
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-3 items-center">

                <div className="text-center">
                  <img
                    src="https://upload.wikimedia.org/wikipedia/en/5/53/Arsenal_FC.svg"
                    alt=""
                    className="w-20 h-20 mx-auto"
                  />

                  <h3 className="mt-4 font-bold">
                    Arsenal
                  </h3>
                </div>

                <div className="text-center">
                  <div className="text-6xl font-black">
                    2 - 1
                  </div>

                  <div className="text-slate-400 mt-2">
                    HT 1-0
                  </div>
                </div>

                <div className="text-center">
                  <img
                    src="https://upload.wikimedia.org/wikipedia/en/c/cc/Chelsea_FC.svg"
                    alt=""
                    className="w-20 h-20 mx-auto"
                  />

                  <h3 className="mt-4 font-bold">
                    Chelsea
                  </h3>
                </div>
              </div>

              <div className="mt-8 space-y-2 text-sm text-slate-300">
                <p>12' Martin Ødegaard</p>
                <p>45+2' Bukayo Saka</p>
                <p>45' Nicolas Jackson</p>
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
              "
              >
                <Play size={18} />
                Watch Live
              </button>
            </div>
          </motion.div>

        </div>

        {/* Live Ticker */}
        <div
          className="
          mt-12
          grid
          lg:grid-cols-5
          gap-4
        "
        >
          {[
            "ARS 2-1 CHE",
            "MCI 1-0 NEW",
            "BAR 0-0 RMA",
            "MIL 1-1 INT",
            "PSG 2-0 LIL",
          ].map((match) => (
            <div
              key={match}
              className="
              bg-slate-900
              border
              border-slate-800
              rounded-xl
              p-4
              text-center
              font-semibold
            "
            >
              {match}
            </div>
          ))}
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
