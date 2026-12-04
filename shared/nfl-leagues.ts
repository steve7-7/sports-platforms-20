/**
 * The NFL / NCAA FBS competition catalogue.
 *
 * Highlightly has no `/leagues` endpoint for american-football (the OpenAPI
 * spec exposes only /teams, /matches, /highlights and /standings), so this
 * list is curated from the provider's published coverage. It is the single
 * source of truth for:
 *
 *   - the competition picker on /nfl
 *   - the server-side standings filter (leagueType + leagueName + phase)
 *   - the crawler-visible keyword list and ItemList in that page's <head>
 *
 * The entries are NOT all the same kind of thing, which is why they carry a
 * `phase`:
 *
 *   season   an NFL season phase    (leagueType NFL)  — Regular Season, Super Bowl…
 *   division an NFL division        (leagueType NFL)  — named via `division` upstream
 *   conference an NCAA conference   (leagueType NCAA) — named via `leagueName`
 *   postseason an NCAA postseason   (leagueType NCAA) — named via `leagueName`
 *   event    an NFL event           (leagueType NFL)  — the Draft, a Pro Bowl
 *
 * `upstream` is what the provider calls the block in its standings payload;
 * `group` is what the picker shows. Keeping both means the UI can label a
 * competition "NFL Playoffs" while matching the provider's own wording.
 */

export type NflLeaguePhase = "season" | "division" | "conference" | "postseason" | "event";

export interface NflLeague {
  /** Stable slug, used in URLs and as the React key. */
  id: string;
  /** Display name, matching the provider's catalogue. */
  name: string;
  /** Short label for chips and tables. */
  short: string;
  /** Upstream `leagueType` value: NFL or NCAA. */
  leagueType: "NFL" | "NCAA";
  /** Upstream `leagueName`, for standings filtering. */
  upstream: string;
  phase: NflLeaguePhase;
  /** Extra terms the page should rank for. */
  keywords?: string[];
}

export const NFL_LEAGUES: NflLeague[] = [
  // ---- NFL season phases -------------------------------------------------
  {
    id: "nfl-regular-season",
    name: "NFL Regular Season",
    short: "Regular Season",
    leagueType: "NFL",
    upstream: "American Football Conference",
    phase: "season",
    keywords: ["nfl schedule", "nfl week", "nfl standings", "nfl results"],
  },
  {
    id: "nfl-playoffs",
    name: "NFL Playoffs",
    short: "Playoffs",
    leagueType: "NFL",
    upstream: "American Football Conference",
    phase: "season",
    keywords: ["nfl playoff bracket", "wild card", "divisional round", "afc championship", "nfc championship"],
  },
  {
    id: "super-bowl",
    name: "Super Bowl",
    short: "Super Bowl",
    leagueType: "NFL",
    upstream: "American Football Conference",
    phase: "season",
    keywords: ["super bowl score", "super bowl winner", "super bowl lxi", "super bowl odds"],
  },
  {
    id: "nfl-preseason",
    name: "NFL Preseason",
    short: "Preseason",
    leagueType: "NFL",
    upstream: "American Football Conference",
    phase: "season",
    keywords: ["nfl preseason schedule", "hall of fame game"],
  },
  {
    id: "nfl-pro-bowl",
    name: "NFL Pro Bowl",
    short: "Pro Bowl",
    leagueType: "NFL",
    upstream: "American Football Conference",
    phase: "event",
    keywords: ["pro bowl games", "afc vs nfc all stars"],
  },
  {
    id: "nfl-draft",
    name: "NFL Draft",
    short: "Draft",
    leagueType: "NFL",
    upstream: "American Football Conference",
    phase: "event",
    keywords: ["nfl draft picks", "draft order", "round 1", "mock draft"],
  },

  // ---- NCAA FBS conferences ---------------------------------------------
  {
    id: "sec",
    name: "Southeastern Conference",
    short: "SEC",
    leagueType: "NCAA",
    upstream: "Southeastern Conference",
    phase: "conference",
    keywords: ["sec football scores", "sec standings", "sec championship"],
  },
  {
    id: "big-ten",
    name: "Big Ten Conference",
    short: "Big Ten",
    leagueType: "NCAA",
    upstream: "Big Ten Conference",
    phase: "conference",
    keywords: ["big ten football", "big ten standings", "big ten championship"],
  },
  {
    id: "big-12",
    name: "Big 12 Conference",
    short: "Big 12",
    leagueType: "NCAA",
    upstream: "Big 12 Conference",
    phase: "conference",
    keywords: ["big 12 football", "big 12 standings", "big 12 championship"],
  },
  {
    id: "acc",
    name: "Atlantic Coast Conference",
    short: "ACC",
    leagueType: "NCAA",
    upstream: "Atlantic Coast Conference",
    phase: "conference",
    keywords: ["acc football", "acc standings", "acc championship"],
  },
  {
    id: "pac-12",
    name: "Pac-12 Conference",
    short: "Pac-12",
    leagueType: "NCAA",
    upstream: "Pac-12 Conference",
    phase: "conference",
    keywords: ["pac-12 football", "pac-12 standings"],
  },
  {
    id: "aac",
    name: "American Athletic Conference",
    short: "AAC",
    leagueType: "NCAA",
    upstream: "American Athletic Conference",
    phase: "conference",
    keywords: ["aac football", "american athletic conference standings"],
  },
  {
    id: "mountain-west",
    name: "Mountain West Conference",
    short: "MWC",
    leagueType: "NCAA",
    upstream: "Mountain West Conference",
    phase: "conference",
    keywords: ["mountain west football", "mwc standings"],
  },
  {
    id: "conference-usa",
    name: "Conference USA",
    short: "C-USA",
    leagueType: "NCAA",
    upstream: "Conference USA",
    phase: "conference",
    keywords: ["c-usa football", "conference usa standings"],
  },
  {
    id: "mac",
    name: "Mid-American Conference",
    short: "MAC",
    leagueType: "NCAA",
    upstream: "Mid-American Conference",
    phase: "conference",
    keywords: ["mac football", "mac standings", "mac championship"],
  },
  {
    id: "sun-belt-east",
    name: "Sun Belt - East",
    short: "Sun Belt East",
    leagueType: "NCAA",
    upstream: "Sun Belt - East",
    phase: "conference",
    keywords: ["sun belt football", "sun belt east standings"],
  },
  {
    id: "sun-belt-west",
    name: "Sun Belt - West",
    short: "Sun Belt West",
    leagueType: "NCAA",
    upstream: "Sun Belt - West",
    phase: "conference",
    keywords: ["sun belt football", "sun belt west standings"],
  },
  {
    id: "fbs-independents",
    name: "FBS Independents",
    short: "Independents",
    leagueType: "NCAA",
    upstream: "FBS Independents",
    phase: "conference",
    keywords: ["fbs independents", "notre dame football schedule"],
  },

  // ---- NCAA postseason ---------------------------------------------------
  {
    id: "college-football-playoff",
    name: "College Football Playoff",
    short: "CFP",
    leagueType: "NCAA",
    upstream: "College Football Playoff",
    phase: "postseason",
    keywords: ["cfp rankings", "cfp bracket", "college football playoff scores", "national championship"],
  },
  {
    id: "bowl-games",
    name: "Bowl Games",
    short: "Bowls",
    leagueType: "NCAA",
    upstream: "Bowl Games",
    phase: "postseason",
    keywords: ["bowl schedule", "bowl scores", "bowl game results"],
  },
];

/** League types the provider accepts on `/matches` and `/standings`. */
export const NFL_LEAGUE_TYPES = [
  { value: "NFL", label: "NFL" },
  { value: "NCAA", label: "NCAA FBS" },
] as const;

export function nflLeaguesFor(leagueType: "NFL" | "NCAA" | "all" = "all"): NflLeague[] {
  if (leagueType === "all") return NFL_LEAGUES;
  return NFL_LEAGUES.filter((l) => l.leagueType === leagueType);
}

export function findNflLeague(id: string | null | undefined): NflLeague | null {
  if (!id) return null;
  return NFL_LEAGUES.find((l) => l.id === id) ?? null;
}

/**
 * Every keyword the NFL page should rank for, de-duplicated and ordered so the
 * most-searched terms come first. Kept in one place so the page <head>, the
 * visible keyword list and the structured data cannot drift apart.
 */
export function nflKeywords(): string[] {
  const base = [
    "NFL scores",
    "NFL live scores",
    "NFL standings",
    "NFL schedule",
    "NFL results",
    "American football scores",
    "football scores today",
    "NCAA football scores",
    "college football scores",
    "college football standings",
  ];
  const leagueKeywords = NFL_LEAGUES.flatMap((l) => [
    l.name,
    `${l.short} scores`,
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
