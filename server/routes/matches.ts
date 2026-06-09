import { RequestHandler } from 'express';

const SPORTS_API_BASE_URL = 'https://sports.highlightly.net';
const API_KEY = process.env.SPORTS_API_KEY;

export interface Match {
  id: string;
  homeTeam: string;
  awayTeam: string;
  homeScore: number;
  awayScore: number;
  minute: number;
  status: 'live' | 'finished' | 'upcoming';
  league?: string;
  timestamp?: string;
  date?: string;
  time?: string;
  possessionHome?: number;
  possessionAway?: number;
  shotsHome?: number;
  shotsAway?: number;
  homeTeamLogo?: string;
  awayTeamLogo?: string;
  homeTeamFlag?: string;
  awayTeamFlag?: string;
}

export const getMatchesHandler: RequestHandler = async (req, res) => {
  try {
    if (!API_KEY) {
      return res.status(500).json({
        error: 'SPORTS_API_KEY is not configured',
      });
    }

    const today = new Date().toISOString().split('T')[0];
    const response = await fetch(
      `${SPORTS_API_BASE_URL}/football/matches?date=${today}&limit=100`,
      {
        headers: {
          'x-rapidapi-key': API_KEY,
        },
      }
    );

    if (!response.ok) {
      throw new Error(`API returned status ${response.status}`);
    }

    const { data, pagination } = await response.json();

    const matches: Match[] = data
      .filter((match: any) => {
        const status = match.state?.description || '';
        // Include live, first/second half, and upcoming matches
        return status === 'LIVE' ||
               status === 'HALFTIME' ||
               status === 'ONGOING' ||
               status === 'First half' ||
               status === 'Second half' ||
               status === 'Not started';
      })
      .map((match: any) => ({
        id: match.id?.toString() || Math.random().toString(),
        homeTeam: match.homeTeam?.name || 'Unknown',
        awayTeam: match.awayTeam?.name || 'Unknown',
        homeScore: match.state?.score?.current?.[0] || 0,
        awayScore: match.state?.score?.current?.[1] || 0,
        minute: parseMinute(match.state?.liveData?.minute),
        status: 'live',
        league: match.competitionName || 'Football',
        timestamp: match.kickOff,
        possessionHome: match.state?.liveData?.possession?.[0],
        possessionAway: match.state?.liveData?.possession?.[1],
        shotsHome: match.state?.liveData?.shots?.current?.[0],
        shotsAway: match.state?.liveData?.shots?.current?.[1],
        homeTeamLogo: match.homeTeam?.logo,
        awayTeamLogo: match.awayTeam?.logo,
        homeTeamFlag: match.homeTeam?.countryFlag,
        awayTeamFlag: match.awayTeam?.countryFlag,
      }));

    res.json({
      matches,
      total: pagination?.totalCount || data.length,
      count: matches.length,
    });
  } catch (error) {
    console.error('Error fetching matches:', error);
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Failed to fetch matches',
    });
  }
};

export const getLiveMatchesHandler: RequestHandler = async (req, res) => {
  try {
    console.log('[LIVE MATCHES] Request received');

    if (!API_KEY) {
      console.error('[LIVE MATCHES] API_KEY not configured');
      return res.status(500).json({
        error: 'SPORTS_API_KEY is not configured',
      });
    }

    const today = new Date().toISOString().split('T')[0];
    console.log(`[LIVE MATCHES] Fetching matches for date: ${today}`);

    const response = await fetch(
      `${SPORTS_API_BASE_URL}/football/matches?date=${today}&limit=100`,
      {
        headers: {
          'x-rapidapi-key': API_KEY,
        },
      }
    );

    console.log(`[LIVE MATCHES] API Response status: ${response.status}`);

    if (!response.ok) {
      throw new Error(`API returned status ${response.status}`);
    }

    const { data } = await response.json();
    console.log(`[LIVE MATCHES] Total matches from API: ${data.length}`);

    // Log match statuses to debug
    const statuses = data.map((m: any) => m.state?.description).reduce((acc: any, status: any) => {
      acc[status] = (acc[status] || 0) + 1;
      return acc;
    }, {});
    console.log('[LIVE MATCHES] Available statuses:', statuses);

    const liveMatches: Match[] = data
      .filter((match: any) => {
        const status = match.state?.description || '';
        // Include live, first/second half, and upcoming matches
        return status === 'LIVE' ||
               status === 'HALFTIME' ||
               status === 'ONGOING' ||
               status === 'First half' ||
               status === 'Second half' ||
               status === 'Not started';
      })
      .map((match: any) => {
        const kickOffDate = match.kickOff ? new Date(match.kickOff) : null;
        return {
          id: match.id?.toString() || Math.random().toString(),
          homeTeam: match.homeTeam?.name || 'Unknown',
          awayTeam: match.awayTeam?.name || 'Unknown',
          homeScore: match.state?.score?.current?.[0] || 0,
          awayScore: match.state?.score?.current?.[1] || 0,
          minute: parseMinute(match.state?.liveData?.minute),
          status: 'live',
          league: match.competitionName || 'Football',
          timestamp: match.kickOff,
          date: kickOffDate ? kickOffDate.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : undefined,
          time: kickOffDate ? kickOffDate.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: false }) : undefined,
          possessionHome: match.state?.liveData?.possession?.[0],
          possessionAway: match.state?.liveData?.possession?.[1],
          shotsHome: match.state?.liveData?.shots?.current?.[0],
          shotsAway: match.state?.liveData?.shots?.current?.[1],
          homeTeamLogo: match.homeTeam?.logo,
          awayTeamLogo: match.awayTeam?.logo,
          homeTeamFlag: match.homeTeam?.countryFlag,
          awayTeamFlag: match.awayTeam?.countryFlag,
        };
      });

    console.log(`[LIVE MATCHES] Returning ${liveMatches.length} matches`);
    res.json(liveMatches);
  } catch (error) {
    console.error('Error fetching live matches:', error);
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Failed to fetch live matches',
    });
  }
};

function parseMinute(minuteStr?: string): number {
  if (!minuteStr) return 0;
  const match = minuteStr.match(/\d+/);
  return match ? parseInt(match[0]) : 0;
}
