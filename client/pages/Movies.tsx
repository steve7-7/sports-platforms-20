import { ChevronRight, Bell, Search, Moon } from 'lucide-react';
import { motion } from 'framer-motion';
import MovieCard from '@/components/MovieCard';

const movies = [
  {
    id: 1,
    poster: 'https://images.unsplash.com/photo-1635805737707-575885ab0820?w=400&h=500&fit=crop',
    title: 'The Last Kingdom',
    rating: 8.5,
    year: 2024,
  },
  {
    id: 2,
    poster: 'https://images.unsplash.com/photo-1569274218452-d8f16c45b51a?w=400&h=500&fit=crop',
    title: 'Dune: Part Two',
    rating: 9.2,
    year: 2024,
  },
  {
    id: 3,
    poster: 'https://images.unsplash.com/photo-1627874649417-7fd91fc51a46?w=400&h=500&fit=crop',
    title: 'Oppenheimer',
    rating: 8.9,
    year: 2023,
  },
  {
    id: 4,
    poster: 'https://images.unsplash.com/photo-1535632066927-ab7c9ab60908?w=400&h=500&fit=crop',
    title: 'The Ballad of Songbirds',
    rating: 7.8,
    year: 2023,
  },
  {
    id: 5,
    poster: 'https://images.unsplash.com/photo-1541961017774-22349e4a1262?w=400&h=500&fit=crop',
    title: 'Avatar: The Way of Water',
    rating: 8.3,
    year: 2022,
  },
  {
    id: 6,
    poster: 'https://images.unsplash.com/photo-1570266382853-39ecafaca4e3?w=400&h=500&fit=crop',
    title: 'The Marvels',
    rating: 7.2,
    year: 2023,
  },
  {
    id: 7,
    poster: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=400&h=500&fit=crop',
    title: 'Killers of the Flower Moon',
    rating: 8.4,
    year: 2023,
  },
  {
    id: 8,
    poster: 'https://images.unsplash.com/photo-1611339555312-e607c90352fd?w=400&h=500&fit=crop',
    title: 'Barbie',
    rating: 7.9,
    year: 2023,
  },
];

export default function Movies() {
  return (
    <div className="min-h-screen bg-[#0a1128] text-white">
      {/* Header */}
      <header className="bg-[#0f172e] border-b border-[#1e2940] sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-4 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 bg-red-500 rounded flex items-center justify-center text-white font-bold">
                M
              </div>
              <div className="flex flex-col">
                <span className="font-bold text-lg text-white">
                  MovieHub
                </span>
                <span className="text-xs text-gray-400">Blockbuster Entertainment</span>
              </div>
            </div>
            <nav className="hidden md:flex items-center gap-6 text-sm">
              <a href="/" className="hover:text-emerald-400 transition">Home</a>
              <a href="/movies" className="text-emerald-400">Movies</a>
              <a href="#" className="hover:text-emerald-400 transition">TV Shows</a>
              <a href="#" className="hover:text-emerald-400 transition">Trending</a>
              <a href="#" className="hover:text-emerald-400 transition">My List</a>
            </nav>
            <div className="flex items-center gap-4">
              <div className="hidden md:flex items-center bg-[#141d2f] rounded-lg px-3 py-2 text-sm">
                <Search className="w-4 h-4 text-gray-400 mr-2" />
                <input type="text" placeholder="Search movies..." className="bg-transparent outline-none w-40" />
              </div>
              <button className="p-2 hover:bg-[#141d2f] rounded"><Moon className="w-5 h-5" /></button>
              <button className="p-2 hover:bg-[#141d2f] rounded"><Bell className="w-5 h-5" /></button>
            </div>
          </div>
        </div>
      </header>

      {/* Featured Banner */}
      <section className="relative h-[700px]">
        <img
          src="https://images.unsplash.com/photo-1627874649417-7fd91fc51a46?w=1600&h=700&fit=crop"
          alt="Featured"
          className="
            absolute
            inset-0
            w-full
            h-full
            object-cover
          "
        />

        <div
          className="
            absolute
            inset-0
            bg-gradient-to-r
            from-black
            via-black/70
            to-transparent
          "
        />

        <div className="relative z-10 max-w-7xl mx-auto h-full flex items-center px-4">

          <motion.div 
            className="max-w-2xl"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8 }}
          >

            <span className="bg-red-500 px-4 py-2 rounded-full text-sm font-bold">
              TRENDING NOW
            </span>

            <h1 className="text-7xl font-black mt-6 leading-tight">
              Watch Every Story.
              <span className="text-emerald-400 block">
                Feel Every Moment.
              </span>
            </h1>

            <p className="text-slate-300 mt-6 text-lg max-w-xl">
              Discover blockbuster movies, trending TV shows and exclusive content from around the world.
            </p>

            <div className="flex gap-4 mt-8">

              <button className="bg-emerald-500 hover:bg-emerald-400 text-black px-8 py-4 rounded-xl font-bold transition">
                Watch Now
              </button>

              <button className="border border-slate-700 px-8 py-4 rounded-xl font-semibold hover:border-slate-600 transition">
                View Trailer
              </button>

            </div>

          </motion.div>

        </div>

      </section>

      {/* Trending Movies */}
      <section className="py-20 bg-[#0a1128]">

        <div className="max-w-7xl mx-auto px-4">

          <div className="flex items-center justify-between mb-10">
            <h2 className="text-4xl font-black">
              Trending Movies
            </h2>
            <a href="#" className="text-emerald-400 text-sm hover:underline flex items-center gap-1">
              View All <ChevronRight size={16} />
            </a>
          </div>

          <div className="grid md:grid-cols-2 lg:grid-cols-5 gap-6">

            {movies.map((movie) => (
              <motion.div
                key={movie.id}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.3 }}
              >
                <MovieCard {...movie} />
              </motion.div>
            ))}

          </div>

        </div>

      </section>

      {/* CTA Section */}
      <section className="py-20 bg-gradient-to-r from-red-600/20 to-emerald-600/20 border-t border-slate-800">

        <div className="max-w-4xl mx-auto px-4 text-center">

          <h2 className="text-4xl font-black mb-6">
            Join Millions of Viewers
          </h2>

          <p className="text-slate-300 text-lg mb-8">
            Get unlimited access to blockbusters, originals, and more. Start streaming today.
          </p>

          <button className="bg-emerald-500 hover:bg-emerald-400 text-black px-8 py-4 rounded-xl font-bold transition">
            Start Free Trial
          </button>

        </div>

      </section>

      {/* Footer */}
      <footer className="bg-[#0f172e] border-t border-[#1e2940] py-8">
        <div className="max-w-7xl mx-auto px-4">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-8 mb-8">
            <div>
              <h4 className="font-bold mb-3 text-sm">Browse</h4>
              <ul className="space-y-2 text-xs text-gray-400">
                <li><a href="#" className="hover:text-emerald-400">All Movies</a></li>
                <li><a href="#" className="hover:text-emerald-400">TV Shows</a></li>
                <li><a href="#" className="hover:text-emerald-400">Trending</a></li>
                <li><a href="#" className="hover:text-emerald-400">New Releases</a></li>
              </ul>
            </div>
            <div>
              <h4 className="font-bold mb-3 text-sm">Account</h4>
              <ul className="space-y-2 text-xs text-gray-400">
                <li><a href="#" className="hover:text-emerald-400">My Profile</a></li>
                <li><a href="#" className="hover:text-emerald-400">My List</a></li>
                <li><a href="#" className="hover:text-emerald-400">Settings</a></li>
                <li><a href="#" className="hover:text-emerald-400">Sign Out</a></li>
              </ul>
            </div>
            <div>
              <h4 className="font-bold mb-3 text-sm">Company</h4>
              <ul className="space-y-2 text-xs text-gray-400">
                <li><a href="#" className="hover:text-emerald-400">About</a></li>
                <li><a href="#" className="hover:text-emerald-400">Blog</a></li>
                <li><a href="#" className="hover:text-emerald-400">Careers</a></li>
                <li><a href="#" className="hover:text-emerald-400">Contact</a></li>
              </ul>
            </div>
            <div>
              <h4 className="font-bold mb-3 text-sm">Legal</h4>
              <ul className="space-y-2 text-xs text-gray-400">
                <li><a href="#" className="hover:text-emerald-400">Privacy</a></li>
                <li><a href="#" className="hover:text-emerald-400">Terms</a></li>
                <li><a href="#" className="hover:text-emerald-400">Cookie Policy</a></li>
              </ul>
            </div>
          </div>

          <div className="border-t border-[#1e2940] pt-6 text-center text-xs text-gray-500">
            <p>© 2024 MovieHub. All rights reserved.</p>
          </div>
        </div>
      </footer>
    </div>
  );
}
