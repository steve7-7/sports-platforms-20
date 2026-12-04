import "./global.css";

import { Toaster } from "@/components/ui/toaster";
import { createRoot } from "react-dom/client";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import Index from "./pages/Index";
import Dashboard from "./pages/Dashboard";
import MatchDetail from "./pages/MatchDetail";
import Movies from "./pages/Movies";
import Standings from "./pages/Standings";
import Players from "./pages/Players";
import Player from "./pages/Player";
import Basketball from "./pages/Basketball";
import BasketballMatchDetail from "./pages/BasketballMatchDetail";
import AmericanFootball from "./pages/AmericanFootball";
import NotFound from "./pages/NotFound";

const queryClient = new QueryClient();

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<Index />} />
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/match/:matchId" element={<MatchDetail />} />
          <Route path="/standings" element={<Standings />} />
          <Route path="/players" element={<Players />} />
          {/* Search lives at /search?q= so the SearchAction declared in
              index.html's structured data points at a real page. Both paths
              render the same component and read the same query parameter. */}
          <Route path="/search" element={<Players />} />
          <Route path="/player/:playerId" element={<Player />} />
          <Route path="/basketball" element={<Basketball />} />
          <Route path="/basketball/match/:matchId" element={<BasketballMatchDetail />} />
          {/* American football sits directly after basketball, matching the
              order of the sport switcher on the home page. */}
          <Route path="/nfl" element={<AmericanFootball />} />
          <Route path="/american-football" element={<AmericanFootball />} />
          <Route path="/movies" element={<Movies />} />
          {/* ADD ALL CUSTOM ROUTES ABOVE THE CATCH-ALL "*" ROUTE */}
          <Route path="*" element={<NotFound />} />
        </Routes>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

createRoot(document.getElementById("root")!).render(<App />);

/**
 * Drop the crawler-visible header the SEO build step injects into
 * `dist/spa/<page>/index.html`.
 *
 * Those documents ship an <h1> and a competition list inside
 * `<div id="ssr-seo">` so a crawler that does not run JavaScript still sees
 * what the page is about. React only owns `#root`, so without this the block
 * would linger above the app once it mounts. Each page states the same words
 * in its own header, so removing it is not a content change — it just stops
 * the two from being shown at once.
 */
document.getElementById("ssr-seo")?.remove();
document.getElementById("ssr-nfl")?.remove();
