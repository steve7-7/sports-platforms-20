import "dotenv/config";
import express from "express";
import cors from "cors";
import { handleDemo } from "./routes/demo";
import { getMatchesHandler, getLiveMatchesHandler } from "./routes/matches";
import { getCountriesHandler, getCountryLeaguesHandler } from "./routes/countries";
import { getLeaguesHandler, getLeagueDetailHandler, getLeagueStandingsHandler, getLeagueTeamsHandler } from "./routes/leagues";

export function createServer() {
  const app = express();

  // Middleware
  app.use(cors());
  app.use(express.json());
  app.use(express.urlencoded({ extended: true }));

  // Example API routes
  app.get("/api/ping", (_req, res) => {
    const ping = process.env.PING_MESSAGE ?? "ping";
    res.json({ message: ping });
  });

  app.get("/api/demo", handleDemo);

  // Sports API routes
  app.get("/api/matches", getMatchesHandler);
  app.get("/api/live-matches", getLiveMatchesHandler);
  app.get("/api/countries", getCountriesHandler);
  app.get("/api/countries/:countryCode", getCountryLeaguesHandler);
  app.get("/api/leagues", getLeaguesHandler);
  app.get("/api/leagues/:leagueId", getLeagueDetailHandler);
  app.get("/api/leagues/:leagueId/standings", getLeagueStandingsHandler);
  app.get("/api/leagues/:leagueId/teams", getLeagueTeamsHandler);

  return app;
}
