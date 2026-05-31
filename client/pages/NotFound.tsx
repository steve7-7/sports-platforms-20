import { useLocation } from "react-router-dom";
import { useEffect } from "react";

const NotFound = () => {
  const location = useLocation();

  useEffect(() => {
    console.error(
      "404 Error: User attempted to access non-existent route:",
      location.pathname,
    );
  }, [location.pathname]);

  return (
    <div className="min-h-screen bg-[#0a1128] text-white flex flex-col">
      <header className="bg-[#0f172e] border-b border-[#1e2940] py-4 px-4">
        <div className="max-w-7xl mx-auto flex items-center gap-3">
          <div className="w-8 h-8 bg-[#00ff88] rounded flex items-center justify-center text-black font-bold">
            S
          </div>
          <div>
            <span className="font-bold text-lg">ScoreHub</span>
          </div>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-4">
        <div className="text-center">
          <h1 className="text-6xl font-bold mb-4 text-[#00ff88]">404</h1>
          <p className="text-2xl font-bold mb-4">Page Not Found</p>
          <p className="text-gray-400 mb-8 max-w-md">This page doesn't exist yet. Let us know what you'd like to see here!</p>
          <a href="/" className="inline-block px-6 py-3 bg-[#00ff88] text-black font-bold rounded hover:bg-[#00e67e] transition">
            Return to Home
          </a>
        </div>
      </main>

      <footer className="bg-[#0f172e] border-t border-[#1e2940] py-6 px-4">
        <div className="max-w-7xl mx-auto text-center text-xs text-gray-500">
          Made with ❤️ for sports fans
        </div>
      </footer>
    </div>
  );
};

export default NotFound;
