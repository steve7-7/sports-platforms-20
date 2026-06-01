import { motion } from "framer-motion";
import {
  Clock,
  TrendingUp,
  ChevronRight,
} from "lucide-react";

interface NewsArticle {
  id: number;
  title: string;
  category: string;
  image: string;
  time: string;
  featured?: boolean;
}

const newsData: NewsArticle[] = [
  {
    id: 1,
    title:
      "Arsenal Edge Chelsea In Dramatic London Derby",
    category: "Premier League",
    image:
      "https://images.unsplash.com/photo-1547347298-4074fc3086f0?w=800&q=80",
    time: "15 mins ago",
    featured: true,
  },
  {
    id: 2,
    title:
      "Real Madrid Confirm New Summer Signing",
    category: "La Liga",
    image:
      "https://images.unsplash.com/photo-1517466787929-bc90951d0974?w=800&q=80",
    time: "42 mins ago",
  },
  {
    id: 3,
    title:
      "NBA Finals: Celtics Take Series Lead",
    category: "Basketball",
    image:
      "https://images.unsplash.com/photo-1546519638-68e109498ffc?w=800&q=80",
    time: "1 hour ago",
  },
  {
    id: 4,
    title:
      "Hamilton Secures Pole Position In Monaco",
    category: "Formula 1",
    image:
      "https://images.unsplash.com/photo-1503376780353-7e6692767b70?w=800&q=80",
    time: "2 hours ago",
  },
];

const trendingTopics = [
  "Arsenal sign new striker for £60m",
  "Lakers extend winning streak",
  "Monaco GP starts Sunday",
];

const categories = [
  "Football",
  "Basketball",
  "Tennis",
  "Formula 1",
  "Baseball",
  "Rugby",
];

export default function SportsNewsSection() {
  const featured = newsData[0];
  const latest = newsData.slice(1);

  return (
    <section className="max-w-7xl mx-auto px-4 py-16">
      {/* Trending Ticker */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true }}
        className="
          bg-gradient-to-r
          from-cyan-500/20
          to-green-500/20
          border
          border-cyan-500/30
          p-4
          rounded-2xl
          flex
          items-center
          gap-6
          overflow-hidden
          mb-12
        "
      >
        <div className="flex items-center gap-2 flex-shrink-0">
          <TrendingUp className="text-cyan-400" size={20} />
          <span className="font-bold text-sm">TRENDING</span>
        </div>

        <motion.div
          animate={{
            x: ["-0%", "-100%"],
          }}
          transition={{
            duration: 15,
            repeat: Infinity,
            ease: "linear",
          }}
          className="flex gap-8 whitespace-nowrap"
        >
          {[...trendingTopics, ...trendingTopics].map((topic, index) => (
            <span key={index} className="text-sm">
              {topic}
            </span>
          ))}
        </motion.div>
      </motion.div>

      {/* Section Header */}
      <div className="flex items-center justify-between mb-10">
        <div>
          <h2 className="text-4xl font-black">
            Latest Sports News
          </h2>

          <p className="text-slate-400 mt-2">
            Breaking stories, transfers, analysis and match reports.
          </p>
        </div>

        <button className="flex items-center gap-2 text-cyan-400 hover:text-cyan-300 transition">
          View All
          <ChevronRight size={18} />
        </button>
      </div>

      {/* Category Filter */}
      <div className="flex flex-wrap gap-3 mb-12">
        {categories.map((cat) => (
          <button
            key={cat}
            className="
              px-4
              py-2
              rounded-full
              bg-slate-800
              hover:bg-cyan-500
              text-sm
              transition
            "
          >
            {cat}
          </button>
        ))}
      </div>

      {/* Articles Grid */}
      <div className="grid lg:grid-cols-3 gap-8">
        {/* FEATURED ARTICLE */}
        <motion.article
          initial={{
            opacity: 0,
            scale: 0.9,
          }}
          whileInView={{
            opacity: 1,
            scale: 1,
          }}
          viewport={{ once: true }}
          transition={{
            duration: 0.5,
          }}
          whileHover={{ y: -6 }}
          className="
            lg:col-span-2
            bg-slate-900/50
            rounded-3xl
            overflow-hidden
            border
            border-slate-800
            cursor-pointer
            group
          "
        >
          <div className="relative">
            <img
              src={featured.image}
              alt={featured.title}
              className="h-[420px] w-full object-cover group-hover:scale-105 transition duration-300"
            />

            <div
              className="
                absolute
                inset-0
                bg-gradient-to-t
                from-black
                via-black/40
                to-transparent
              "
            />

            <div className="absolute bottom-8 left-8">
              <span
                className="
                bg-red-500
                px-3
                py-1
                rounded-full
                text-sm
                font-bold
              "
              >
                BREAKING
              </span>

              <h3
                className="
                text-3xl
                font-black
                mt-4
                max-w-xl
              "
              >
                {featured.title}
              </h3>

              <div className="flex gap-4 mt-3">
                <span className="text-cyan-400 text-sm">
                  {featured.category}
                </span>

                <span className="text-slate-300 text-sm">
                  {featured.time}
                </span>
              </div>
            </div>
          </div>
        </motion.article>

        {/* SIDE ARTICLES */}
        <div className="space-y-6">
          {latest.map((item, index) => (
            <motion.article
              key={item.id}
              initial={{
                opacity: 0,
                scale: 0.9,
              }}
              whileInView={{
                opacity: 1,
                scale: 1,
              }}
              viewport={{ once: true }}
              transition={{
                duration: 0.5,
                delay: index * 0.1,
              }}
              whileHover={{
                x: 6,
              }}
              className="
                bg-slate-900/50
                rounded-2xl
                p-4
                border
                border-slate-800
                cursor-pointer
                hover:border-cyan-500/50
                transition
              "
            >
              <div className="flex gap-4">
                <img
                  src={item.image}
                  alt={item.title}
                  className="
                    w-28
                    h-24
                    rounded-xl
                    object-cover
                    flex-shrink-0
                  "
                />

                <div className="flex-1 min-w-0">
                  <span
                    className="
                    text-cyan-400
                    text-xs
                    font-semibold
                  "
                  >
                    {item.category}
                  </span>

                  <h4
                    className="
                    font-bold
                    mt-2
                    line-clamp-2
                    text-sm
                  "
                  >
                    {item.title}
                  </h4>

                  <div
                    className="
                    flex
                    items-center
                    gap-2
                    text-slate-400
                    text-xs
                    mt-3
                  "
                  >
                    <Clock size={14} />
                    {item.time}
                  </div>
                </div>
              </div>
            </motion.article>
          ))}
        </div>
      </div>
    </section>
  );
}
