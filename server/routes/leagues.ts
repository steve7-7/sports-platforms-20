import { RequestHandler } from 'express';

const SPORTS_API_BASE_URL = 'https://sports.highlightly.net';
const API_KEY = process.env.SPORTS_API_KEY;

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

    if (!API_KEY) {
      console.error('[LEAGUE STANDINGS] API_KEY not configured');
      return res.status(500).json({
        error: 'SPORTS_API_KEY is not configured',
      });
    }

    if (!leagueId) {
      return res.status(400).json({
        error: 'League ID is required',
      });
    }

    console.log(`[LEAGUE STANDINGS] Fetching standings for league: ${leagueId}`);

    const response = await fetch(
      `${SPORTS_API_BASE_URL}/football/leagues/${leagueId}/standings`,
      {
        headers: {
          'x-rapidapi-key': API_KEY,
        },
      }
    );

    console.log(`[LEAGUE STANDINGS] API Response status: ${response.status}`);

    if (!response.ok) {
      throw new Error(`API returned status ${response.status}`);
    }

    const data = await response.json();
    console.log(`[LEAGUE STANDINGS] Received standings for league: ${leagueId}`);

    res.json(data);
  } catch (error) {
    console.error('Error fetching league standings:', error);
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Failed to fetch league standings',
    });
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
