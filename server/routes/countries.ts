import { RequestHandler } from 'express';

const SPORTS_API_BASE_URL = 'https://sports.highlightly.net';
const API_KEY = process.env.SPORTS_API_KEY;

export interface Country {
  code: string;
  name: string;
  flag?: string;
  continent?: string;
  leaguesCount?: number;
}

export const getCountriesHandler: RequestHandler = async (req, res) => {
  try {
    console.log('[COUNTRIES] Request received');

    if (!API_KEY) {
      console.error('[COUNTRIES] API_KEY not configured');
      return res.status(500).json({
        error: 'SPORTS_API_KEY is not configured',
      });
    }

    console.log('[COUNTRIES] Fetching countries...');

    const response = await fetch(
      `${SPORTS_API_BASE_URL}/football/countries`,
      {
        headers: {
          'x-rapidapi-key': API_KEY,
        },
      }
    );

    console.log(`[COUNTRIES] API Response status: ${response.status}`);

    if (!response.ok) {
      throw new Error(`API returned status ${response.status}`);
    }

    const data = await response.json();
    console.log(`[COUNTRIES] Total countries from API: ${data.data?.length || 0}`);

    const countries: Country[] = (data.data || []).map((country: any) => ({
      code: country.code || country.id,
      name: country.name,
      flag: country.flag,
      continent: country.continent,
      leaguesCount: country.leagueCount || 0,
    }));

    console.log(`[COUNTRIES] Returning ${countries.length} countries`);
    res.json({
      countries,
      total: countries.length,
    });
  } catch (error) {
    console.error('Error fetching countries:', error);
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Failed to fetch countries',
    });
  }
};

export const getCountryLeaguesHandler: RequestHandler = async (req, res) => {
  try {
    const { countryCode } = req.params;
    console.log(`[COUNTRY LEAGUES] Request received for country: ${countryCode}`);

    if (!API_KEY) {
      console.error('[COUNTRY LEAGUES] API_KEY not configured');
      return res.status(500).json({
        error: 'SPORTS_API_KEY is not configured',
      });
    }

    if (!countryCode) {
      return res.status(400).json({
        error: 'Country code is required',
      });
    }

    console.log(`[COUNTRY LEAGUES] Fetching leagues for country: ${countryCode}`);

    const response = await fetch(
      `${SPORTS_API_BASE_URL}/football/countries/${countryCode}`,
      {
        headers: {
          'x-rapidapi-key': API_KEY,
        },
      }
    );

    console.log(`[COUNTRY LEAGUES] API Response status: ${response.status}`);

    if (!response.ok) {
      throw new Error(`API returned status ${response.status}`);
    }

    const data = await response.json();
    console.log(`[COUNTRY LEAGUES] Received data for country: ${countryCode}`);

    res.json(data);
  } catch (error) {
    console.error('Error fetching country leagues:', error);
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Failed to fetch country leagues',
    });
  }
};
