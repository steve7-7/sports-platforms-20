import type { RequestHandler } from "express";
import { createCache, describeUpstreamFailure, highlightlyFetch } from "../lib/highlightly-client";

export interface Country {
  code: string;
  name: string;
  /** Country flag / logo URL from the provider. */
  flag?: string;
}

interface UpstreamCountry {
  code?: string;
  name?: string;
  logo?: string;
}

const countriesCache = createCache<{ countries: Country[]; total: number }>(24 * 60 * 60 * 1000);

/**
 * GET /api/countries
 * Upstream: GET /football/countries -> [{ code, name, logo }]
 */
export const getCountriesHandler: RequestHandler = async (_req, res) => {
  const cached = countriesCache.get("all");
  if (cached) return res.json(cached);

  const result = await highlightlyFetch<UpstreamCountry[] | { data?: UpstreamCountry[] }>(
    `/football/countries`,
    { revalidateSeconds: 86_400 },
  );
  if (!result.ok || !result.data) {
    const failure = describeUpstreamFailure(result);
    console.error(`[COUNTRIES] ${failure.code}: ${result.error}`);
    return res.status(502).json(failure);
  }

  const list = Array.isArray(result.data) ? result.data : result.data.data || [];
  const countries: Country[] = list
    .filter((c) => c.code && c.name)
    .map((c) => ({ code: String(c.code), name: String(c.name), flag: c.logo }));

  const payload = { countries, total: countries.length };
  countriesCache.set("all", payload);
  return res.json(payload);
};

/**
 * GET /api/countries/:countryCode
 * Upstream: GET /football/leagues?countryCode=XX
 */
export const getCountryLeaguesHandler: RequestHandler = async (req, res) => {
  const countryCode = String(req.params.countryCode ?? "");
  if (!/^[A-Za-z]{2,3}$/.test(countryCode)) {
    return res.status(400).json({ error: "countryCode must be an ISO country code", code: "BAD_REQUEST" });
  }

  const result = await highlightlyFetch<{
    data?: Array<{
      id?: number;
      name?: string;
      logo?: string;
      country?: { code?: string; name?: string; logo?: string };
      seasons?: Array<{ season?: number }>;
    }>;
  }>(`/football/leagues?countryCode=${encodeURIComponent(countryCode.toUpperCase())}&limit=100`, {
    revalidateSeconds: 3600,
  });
  if (!result.ok || !result.data) {
    const failure = describeUpstreamFailure(result);
    return res.status(502).json(failure);
  }

  const leagues = (result.data.data || []).map((l) => ({
    id: l.id != null ? String(l.id) : "",
    name: l.name,
    logo: l.logo,
    country: l.country,
    seasons: (l.seasons || []).map((s) => s.season).filter((s) => typeof s === "number"),
  }));
  return res.json({ countryCode: countryCode.toUpperCase(), leagues, count: leagues.length });
};
