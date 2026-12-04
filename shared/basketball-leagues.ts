/**
 * Basketball competition catalogue.
 *
 * Unlike american-football, basketball *does* have a live leagues endpoint
 * (`/basketball/leagues`), so this file is not the only source of competition
 * names — it is a curated superset used for discovery.
 *
 * Why a superset: the provider's catalogue depends on the subscription plan.
 * The current plan returns three competitions (Liga ACB, Euroleague, NBA),
 * while basketball coverage on the site is the point of the page at all. So:
 *
 *   - the page keeps rendering whatever the provider returns (live data wins),
 *   - this catalogue supplies the long tail — the leagues fans actually search
 *     for — so the page can rank for them and link to the ones we can serve.
 *
 * Every entry was taken from published league lists, not invented. `providerId`
 * is filled in when the competition is confirmed to exist in the provider's
 * catalogue, so the UI can deep-link it; without an id the entry is still a
 * keyword and a label, just not a filter.
 */

export type BasketballRegion =
  | "North America"
  | "Europe"
  | "Asia"
  | "Oceania"
  | "Americas"
  | "Africa"
  | "International";

export interface BasketballLeagueRef {
  /** Stable slug used as a React key and in URLs. */
  id: string;
  name: string;
  /** Short label for chips and tables. */
  short: string;
  country: string;
  region: BasketballRegion;
  /** Provider league id, when the provider's catalogue includes it. */
  providerId?: string;
  /** Extra search terms this competition should rank for. */
  keywords?: string[];
  /**
   * Set when the short code means more than one competition (CBA is both the
   * Chinese and the Canadian league; NBL is Australia and New Zealand), so the
   * generic "<short> scores" terms would be ambiguous.
   */
  ambiguousShort?: boolean;
}

export const BASKETBALL_LEAGUES: BasketballLeagueRef[] = [
  // ---- North America ----------------------------------------------------
  {
    id: "nba",
    name: "NBA",
    short: "NBA",
    country: "United States",
    region: "North America",
    providerId: "7042",
    keywords: ["nba scores", "nba standings", "nba schedule", "nba live", "nba playoffs", "nba finals"],
  },
  {
    id: "wnba",
    name: "WNBA",
    short: "WNBA",
    country: "United States",
    region: "North America",
    keywords: ["wnba scores", "wnba standings", "wnba schedule"],
  },
  {
    id: "nba-g-league",
    name: "NBA G League",
    short: "G League",
    country: "United States",
    region: "North America",
    keywords: ["g league scores", "nba g league standings"],
  },
  {
    id: "ncaa-basketball",
    name: "NCAA College Basketball",
    short: "NCAA",
    country: "United States",
    region: "North America",
    keywords: ["college basketball scores", "ncaa basketball standings", "march madness", "ncaa tournament"],
  },
  {
    id: "lnbp",
    name: "Liga Nacional de Baloncesto Profesional",
    short: "LNBP",
    country: "Mexico",
    region: "North America",
    keywords: ["lnbp scores", "mexico basketball league"],
  },
  {
    id: "cebl",
    name: "Canadian Elite Basketball League",
    short: "CEBL",
    country: "Canada",
    region: "North America",
    keywords: ["cebl scores", "canadian elite basketball league", "canada basketball league"],
  },

  // ---- Europe ------------------------------------------------------------
  {
    id: "euroleague",
    name: "EuroLeague",
    short: "EuroLeague",
    country: "Europe",
    region: "Europe",
    providerId: "9001",
    keywords: ["euroleague scores", "euroleague standings", "euroleague final four", "euroleague basketball"],
  },
  {
    id: "eurocup",
    name: "EuroCup",
    short: "EuroCup",
    country: "Europe",
    region: "Europe",
    keywords: ["eurocup scores", "eurocup standings"],
  },
  {
    id: "basketball-champions-league",
    name: "Basketball Champions League",
    short: "BCL",
    country: "Europe",
    region: "Europe",
    keywords: ["basketball champions league scores", "bcl standings"],
  },
  {
    id: "liga-acb",
    name: "Liga ACB",
    short: "ACB",
    country: "Spain",
    region: "Europe",
    providerId: "8090",
    keywords: ["liga acb scores", "acb standings", "liga endesa", "spanish basketball league"],
  },
  {
    id: "bsl-turkey",
    name: "Basketbol Süper Ligi",
    short: "BSL",
    country: "Turkey",
    region: "Europe",
    keywords: ["turkish basketball league", "bsl scores", "basketbol super ligi standings"],
  },
  {
    id: "lba-italy",
    name: "Lega Basket Serie A",
    short: "LBA",
    country: "Italy",
    region: "Europe",
    keywords: ["lba scores", "lega basket serie a", "italian basketball league"],
  },
  {
    id: "bbl-germany",
    name: "Basketball Bundesliga",
    short: "BBL",
    country: "Germany",
    region: "Europe",
    keywords: ["bbl scores", "german basketball league", "basketball bundesliga standings"],
  },
  {
    id: "lnb-pro-a",
    name: "LNB Pro A",
    short: "Pro A",
    country: "France",
    region: "Europe",
    keywords: ["lnb pro a scores", "french basketball league", "betclic elite"],
  },
  {
    id: "greek-basket-league",
    name: "Greek Basket League",
    short: "GBL",
    country: "Greece",
    region: "Europe",
    keywords: ["greek basketball league", "gbl scores", "basket league greece"],
  },
  {
    id: "lkl-lithuania",
    name: "Lietuvos Krepšinio Lyga",
    short: "LKL",
    country: "Lithuania",
    region: "Europe",
    keywords: ["lkl scores", "lithuanian basketball league", "lkl standings"],
  },
  {
    id: "aba-league",
    name: "Adriatic League",
    short: "ABA",
    country: "Adriatic region",
    region: "Europe",
    keywords: ["aba league scores", "adriatic league standings", "liga aba"],
  },
  {
    id: "vtb-united-league",
    name: "VTB United League",
    short: "VTB",
    country: "Russia",
    region: "Europe",
    keywords: ["vtb united league scores", "vtb standings"],
  },

  // ---- International / Americas -----------------------------------------
  {
    id: "basketball-africa-league",
    name: "Basketball Africa League",
    short: "BAL",
    country: "Africa",
    region: "Africa",
    keywords: ["bal scores", "basketball africa league standings"],
  },
  {
    id: "lnb-argentina",
    name: "Liga Nacional de Básquet",
    short: "LNB",
    country: "Argentina",
    region: "Americas",
    keywords: ["argentina basketball league", "lnb scores", "liga nacional de basquet standings"],
  },
  {
    id: "nbb-brazil",
    name: "Novo Basquete Brasil",
    short: "NBB",
    country: "Brazil",
    region: "Americas",
    keywords: ["nbb scores", "brazil basketball league", "novo basquete brasil standings"],
  },
  {
    id: "lpb-venezuela",
    name: "Liga Profesional de Baloncesto",
    short: "LPB",
    country: "Venezuela",
    region: "Americas",
    keywords: ["venezuela basketball league", "lpb scores"],
  },

  // ---- Asia / Oceania ----------------------------------------------------
  {
    id: "cba-china",
    name: "Chinese Basketball Association",
    short: "CBA",
    country: "China",
    region: "Asia",
    ambiguousShort: true,
    keywords: ["chinese basketball association scores", "cba china scores", "china basketball league", "cba standings china"],
  },
  {
    id: "b-league-japan",
    name: "B.League",
    short: "B.League",
    country: "Japan",
    region: "Asia",
    keywords: ["b league japan", "japanese basketball league", "b.league scores"],
  },
  {
    id: "pba-philippines",
    name: "Philippine Basketball Association",
    short: "PBA",
    country: "Philippines",
    region: "Asia",
    keywords: ["pba scores", "philippine basketball association", "pba standings"],
  },
  {
    id: "kbl-korea",
    name: "Korean Basketball League",
    short: "KBL",
    country: "South Korea",
    region: "Asia",
    keywords: ["kbl scores", "korean basketball league standings"],
  },
  {
    id: "nbl-australia",
    name: "National Basketball League",
    short: "NBL",
    country: "Australia",
    region: "Oceania",
    ambiguousShort: true,
    keywords: ["nbl australia scores", "australian basketball league", "nbl australia standings"],
  },
];

export const BASKETBALL_REGIONS: BasketballRegion[] = [
  "North America",
  "Europe",
  "Americas",
  "Asia",
  "Oceania",
  "Africa",
  "International",
];

export function findBasketballLeague(id: string | null | undefined): BasketballLeagueRef | null {
  if (!id) return null;
  return BASKETBALL_LEAGUES.find((l) => l.id === id) ?? null;
}

export function basketballLeaguesIn(region: BasketballRegion): BasketballLeagueRef[] {
  return BASKETBALL_LEAGUES.filter((l) => l.region === region);
}

/**
 * Every keyword the basketball page should rank for. Same contract as
 * `nflKeywords()`: one place, de-duplicated, head terms first.
 */
export function basketballKeywords(): string[] {
  const base = [
    "basketball scores",
    "basketball live scores",
    "basketball standings",
    "basketball schedule",
    "basketball results",
    "NBA scores",
    "NBA live scores",
    "NBA standings",
    "NBA scores today",
    "EuroLeague scores",
    "EuroLeague standings",
    "college basketball scores",
    "live basketball scoreboard",
    "basketball scores today",
  ];
  const leagueKeywords = BASKETBALL_LEAGUES.flatMap((l) => [
    l.name,
    ...(l.ambiguousShort ? [] : [`${l.short} scores`, `${l.short} standings`]),
    ...(l.keywords ?? []),
  ]);
  const all = [...base, ...leagueKeywords];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const k of all) {
    const key = k.trim().toLowerCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(k.trim());
  }
  return out;
}
