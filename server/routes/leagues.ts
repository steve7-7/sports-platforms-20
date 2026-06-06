import { RequestHandler } from 'express';

const SPORTS_API_BASE_URL = 'https://sports.highlightly.net';
const API_KEY = process.env.SPORTS_API_KEY;

// Simple in-memory cache to avoid rate limiting
const cache = new Map<string, { data: any; timestamp: number }>();
const CACHE_DURATION_MS = 3600000; // 1 hour

// Sample data for demo when API is unavailable
const DEMO_STANDINGS = {
  data: [
    {
      standings: [
        [
          { rank: 1, team: { id: '1', name: 'Manchester City', logo: 'https://media.api-sports.io/teams/50/logo.png' }, played: 38, wins: 28, draws: 5, losses: 5, goalsFor: 96, goalsAgainst: 35, goalDifference: 61, points: 89 },
          { rank: 2, team: { id: '2', name: 'Arsenal', logo: 'https://media.api-sports.io/teams/42/logo.png' }, played: 38, wins: 27, draws: 5, losses: 6, goalsFor: 91, goalsAgainst: 45, goalDifference: 46, points: 86 },
          { rank: 3, team: { id: '3', name: 'Liverpool', logo: 'https://media.api-sports.io/teams/33/logo.png' }, played: 38, wins: 24, draws: 8, losses: 6, goalsFor: 82, goalsAgainst: 35, goalDifference: 47, points: 80 },
          { rank: 4, team: { id: '4', name: 'Aston Villa', logo: 'https://media.api-sports.io/teams/66/logo.png' }, played: 38, wins: 20, draws: 8, losses: 10, goalsFor: 71, goalsAgainst: 53, goalDifference: 18, points: 68 },
          { rank: 5, team: { id: '5', name: 'Tottenham', logo: 'https://media.api-sports.io/teams/47/logo.png' }, played: 38, wins: 20, draws: 5, losses: 13, goalsFor: 74, goalsAgainst: 62, goalDifference: 12, points: 65 },
          { rank: 6, team: { id: '6', name: 'Chelsea', logo: 'https://media.api-sports.io/teams/49/logo.png' }, played: 38, wins: 18, draws: 9, losses: 11, goalsFor: 77, goalsAgainst: 63, goalDifference: 14, points: 63 },
          { rank: 7, team: { id: '7', name: 'Brighton', logo: 'https://media.api-sports.io/teams/51/logo.png' }, played: 38, wins: 17, draws: 10, losses: 11, goalsFor: 72, goalsAgainst: 62, goalDifference: 10, points: 61 },
          { rank: 8, team: { id: '8', name: 'Brentford', logo: 'https://media.api-sports.io/teams/55/logo.png' }, played: 38, wins: 16, draws: 11, losses: 11, goalsFor: 68, goalsAgainst: 60, goalDifference: 8, points: 59 },
        ]
      ]
    }
  ]
};

function getCacheKey(url: string, headers?: Record<string, string>): string {
  return url;
}

function getFromCache(key: string): any {
  const cached = cache.get(key);
  if (cached && Date.now() - cached.timestamp < CACHE_DURATION_MS) {
    console.log(`[CACHE HIT] ${key}`);
    return cached.data;
  }
  cache.delete(key);
  return null;
}

function setCache(key: string, data: any): void {
  cache.set(key, { data, timestamp: Date.now() });
}

export interface League {
  id: string;
  name: string;
  country?: string;
  countryCode?: string;
  logo?: string;
  type?: string;
  season?: number;
  teamsCount?: number;
  matchesCount?: number;
}

export const getLeaguesHandler: RequestHandler = async (req, res) => {
  try {
    console.log('[LEAGUES] Request received');

    if (!API_KEY) {
      console.error('[LEAGUES] API_KEY not configured');
      return res.status(500).json({
        error: 'SPORTS_API_KEY is not configured',
      });
    }

    const { country, limit = 100, offset = 0 } = req.query;
    console.log(`[LEAGUES] Fetching leagues with params: country=${country}, limit=${limit}, offset=${offset}`);

    let url = `${SPORTS_API_BASE_URL}/football/leagues?limit=${limit}&offset=${offset}`;
    if (country) {
      url += `&country=${country}`;
    }

    const cacheKey = getCacheKey(url);

    // Check cache first
    const cachedData = getFromCache(cacheKey);
    if (cachedData) {
      const leagues: League[] = (cachedData.data || []).map((league: any) => ({
        id: league.id?.toString() || Math.random().toString(),
        name: league.name,
        country: league.country,
        countryCode: league.countryCode,
        logo: league.logo,
        type: league.type,
        season: league.season,
        teamsCount: league.teamsCount,
        matchesCount: league.matchesCount,
      }));
      return res.json({
        leagues,
        total: cachedData.pagination?.totalCount || leagues.length,
        count: leagues.length,
        limit,
        offset,
      });
    }

    const response = await fetch(url, {
      headers: {
        'x-rapidapi-key': API_KEY,
      },
    });

    console.log(`[LEAGUES] API Response status: ${response.status}`);

    if (!response.ok) {
      throw new Error(`API returned status ${response.status}`);
    }

    const data = await response.json();
    console.log(`[LEAGUES] Total leagues from API: ${data.data?.length || 0}`);

    // Cache the response
    setCache(cacheKey, data);

    const leagues: League[] = (data.data || []).map((league: any) => ({
      id: league.id?.toString() || Math.random().toString(),
      name: league.name,
      country: league.country,
      countryCode: league.countryCode,
      logo: league.logo,
      type: league.type,
      season: league.season,
      teamsCount: league.teamsCount,
      matchesCount: league.matchesCount,
    }));

    console.log(`[LEAGUES] Returning ${leagues.length} leagues`);
    res.json({
      leagues,
      total: data.pagination?.totalCount || leagues.length,
      count: leagues.length,
      limit,
      offset,
    });
  } catch (error) {
    console.error('Error fetching leagues:', error);
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Failed to fetch leagues',
    });
  }
};

export const getLeagueDetailHandler: RequestHandler = async (req, res) => {
  try {
    const { leagueId } = req.params;
    console.log(`[LEAGUE DETAIL] Request received for league: ${leagueId}`);

    if (!API_KEY) {
      console.error('[LEAGUE DETAIL] API_KEY not configured');
      return res.status(500).json({
        error: 'SPORTS_API_KEY is not configured',
      });
    }

    if (!leagueId) {
      return res.status(400).json({
        error: 'League ID is required',
      });
    }

    console.log(`[LEAGUE DETAIL] Fetching details for league: ${leagueId}`);

    const response = await fetch(
      `${SPORTS_API_BASE_URL}/football/leagues/${leagueId}`,
      {
        headers: {
          'x-rapidapi-key': API_KEY,
        },
      }
    );

    console.log(`[LEAGUE DETAIL] API Response status: ${response.status}`);

    if (!response.ok) {
      throw new Error(`API returned status ${response.status}`);
    }

    const data = await response.json();
    console.log(`[LEAGUE DETAIL] Received data for league: ${leagueId}`);

    res.json(data);
  } catch (error) {
    console.error('Error fetching league detail:', error);
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Failed to fetch league details',
    });
  }
};

export const getLeagueStandingsHandler: RequestHandler = async (req, res) => {
  try {
    const { leagueId } = req.params;
    console.log(`[LEAGUE STANDINGS] Request received for league: ${leagueId}`);

    if (!leagueId) {
      return res.status(400).json({
        error: 'League ID is required',
      });
    }

    const standingsUrl = `${SPORTS_API_BASE_URL}/football/leagues/${leagueId}/standings`;
    const cacheKey = getCacheKey(standingsUrl);

    // Check cache first
    const cachedData = getFromCache(cacheKey);
    if (cachedData) {
      console.log(`[LEAGUE STANDINGS] Returning cached data for league: ${leagueId}`);
      return res.json(cachedData);
    }

    if (!API_KEY) {
      console.warn('[LEAGUE STANDINGS] API_KEY not configured, using demo data');
      return res.json(DEMO_STANDINGS);
    }

    console.log(`[LEAGUE STANDINGS] Fetching standings for league: ${leagueId}`);

    const response = await fetch(standingsUrl, {
      headers: {
        'x-rapidapi-key': API_KEY,
      },
    });

    console.log(`[LEAGUE STANDINGS] API Response status: ${response.status}`);

    if (!response.ok) {
      if (response.status === 429) {
        console.warn(`[LEAGUE STANDINGS] Rate limited (429). Using demo data.`);
        return res.json(DEMO_STANDINGS);
      }
      throw new Error(`API returned status ${response.status}`);
    }

    const data = await response.json();
    console.log(`[LEAGUE STANDINGS] Received standings for league: ${leagueId}`);

    // Cache the response
    setCache(cacheKey, data);

    res.json(data);
  } catch (error) {
    console.warn('Error fetching league standings, returning demo data:', error);
    res.json(DEMO_STANDINGS);
  }
};

export const getLeagueTeamsHandler: RequestHandler = async (req, res) => {
  try {
    const { leagueId } = req.params;
    console.log(`[LEAGUE TEAMS] Request received for league: ${leagueId}`);

    if (!API_KEY) {
      console.error('[LEAGUE TEAMS] API_KEY not configured');
      return res.status(500).json({
        error: 'SPORTS_API_KEY is not configured',
      });
    }

    if (!leagueId) {
      return res.status(400).json({
        error: 'League ID is required',
      });
    }

    console.log(`[LEAGUE TEAMS] Fetching teams for league: ${leagueId}`);

    const response = await fetch(
      `${SPORTS_API_BASE_URL}/football/leagues/${leagueId}/teams`,
      {
        headers: {
          'x-rapidapi-key': API_KEY,
        },
      }
    );

    console.log(`[LEAGUE TEAMS] API Response status: ${response.status}`);

    if (!response.ok) {
      throw new Error(`API returned status ${response.status}`);
    }

    const data = await response.json();
    console.log(`[LEAGUE TEAMS] Received teams for league: ${leagueId}`);

    res.json(data);
  } catch (error) {
    console.error('Error fetching league teams:', error);
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Failed to fetch league teams',
    });
  }
};
