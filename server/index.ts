import "dotenv/config";
import express from "express";
import cors from "cors";
import { handleDemo } from "./routes/demo";
import { getLiveMatchesHandler, getLiveMatchesHealthHandler } from "./routes/matches";
import { getMatchDetailHandler, getMatchEventsHandler } from "./routes/match-detail";
import { getMatchLineupsHandler } from "./routes/lineups";
import { getMatchBoxScoreHandler, getMatchStatisticsHandler } from "./routes/match-stats";
import { getMatchMomentumHandler } from "./routes/momentum";
import { getPlayerHandler, getPlayerSearchHandler } from "./routes/players";
import {
  getBasketballCountriesHandler,
  getBasketballHeadToHeadHandler,
  getBasketballLeaguesHandler,
  getBasketballMatchDetailHandler,
  getBasketballMatchesHandler,
  getBasketballStandingsHandler,
  getBasketballTeamFormHandler,
  getBasketballTeamStatisticsHandler,
} from "./routes/basketball";
import {
  getAmericanFootballMatchesHandler,
  getAmericanFootballStandingsHandler,
} from "./routes/american-football";
import { getCountriesHandler, getCountryLeaguesHandler } from "./routes/countries";
import { getNewsHandler } from "./routes/news";
import { getEspnScoreboardHandler, getEspnScoreboardsHandler } from "./routes/espn-scores";
import { getEspnCatalogueHandler, getEspnCatalogueSeedHandler } from "./routes/espn-catalogue";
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
  app.get("/api/live-matches", getLiveMatchesHandler);
  app.get("/api/matches/:matchId", getMatchDetailHandler);
  app.get("/api/matches/:matchId/events", getMatchEventsHandler);
  app.get("/api/matches/:matchId/lineups", getMatchLineupsHandler);
  app.get("/api/matches/:matchId/momentum", getMatchMomentumHandler);
  // Player endpoints are top-level: players exist independently of a fixture.
  app.get("/api/players", getPlayerSearchHandler);
  app.get("/api/players/:playerId", getPlayerHandler);

  // Basketball is a separate provider namespace with its own shapes; none of
  // these reuse the football handlers.
  app.get("/api/basketball/countries", getBasketballCountriesHandler);
  app.get("/api/basketball/leagues", getBasketballLeaguesHandler);
  app.get("/api/basketball/matches", getBasketballMatchesHandler);
  app.get("/api/basketball/leagues/:leagueId/standings", getBasketballStandingsHandler);
  app.get("/api/basketball/matches/:matchId", getBasketballMatchDetailHandler);
  app.get("/api/basketball/teams/:teamId/form", getBasketballTeamFormHandler);
  app.get("/api/basketball/teams/:teamId/statistics", getBasketballTeamStatisticsHandler);
  app.get("/api/basketball/head-to-head", getBasketballHeadToHeadHandler);

  // American football (NFL / NCAA FBS) — its own namespace again.
  app.get("/api/american-football/matches", getAmericanFootballMatchesHandler);
  app.get("/api/american-football/standings", getAmericanFootballStandingsHandler);

  // ESPN-backed sports news, normalised to what the cards render.
  app.get("/api/news", getNewsHandler);

  // ESPN scoreboards are an ADDITIONAL football source: Highlightly keeps the
  // primary routes above and stays first in every fetch chain. These exist so
  // a Highlightly outage degrades to fewer leagues rather than no scores.
  app.get("/api/espn/scoreboard", getEspnScoreboardHandler);
  app.get("/api/espn/scoreboards", getEspnScoreboardsHandler);
  app.get("/api/espn/catalogue", getEspnCatalogueHandler);
  app.get("/api/espn/catalogue/seed", getEspnCatalogueSeedHandler);
  app.get("/api/matches/:matchId/statistics", getMatchStatisticsHandler);
  app.get("/api/matches/:matchId/box-score", getMatchBoxScoreHandler);
  app.get("/api/live-matches/health", getLiveMatchesHealthHandler);
  // Backwards-compatible alias: same payload as /api/live-matches
  app.get("/api/matches", getLiveMatchesHandler);
  app.get("/api/countries", getCountriesHandler);
  app.get("/api/countries/:countryCode", getCountryLeaguesHandler);
  app.get("/api/leagues", getLeaguesHandler);
  app.get("/api/leagues/:leagueId", getLeagueDetailHandler);
  app.get("/api/leagues/:leagueId/standings", getLeagueStandingsHandler);
  app.get("/api/leagues/:leagueId/teams", getLeagueTeamsHandler);

  return app;
}
