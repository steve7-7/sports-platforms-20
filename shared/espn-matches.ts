/**
 * ESPN scoreboards, mapped onto this site's match shapes.
 *
 * ESPN is used here as a *second* football source, not a replacement. The
 * Highlightly provider stays exactly where it is at the head of every fetch
 * chain; ESPN answers when Highlightly is over quota, unreachable, or simply
 * does not carry a competition. Both map into the same `LiveMatch` type, so no
 * page or component needs to know which one answered.
 *
 * Endpoint:
 *   https://site.api.espn.com/apis/site/v2/sports/soccer/<league>/scoreboard
 *
 * Everything is normalised here for the same reason as the news mapper: the
 * app, the Express route and the Edge Function all need to agree.
 */
import type { LiveMatch, MatchStatus } from "./sports-core";

/** A football competition ESPN publishes a scoreboard for. */
export interface EspnSoccerLeague {
  /** ESPN's league segment, e.g. `eng.1`. */
  slug: string;
  /** Uses the same name as the Highlightly catalogue where they overlap. */
  name: string;
  country: string;
}

/**
 * The football competitions to pull when ESPN is answering.
 *
 * Ordered by how likely a visitor wants them: the big five European leagues
 * first, then the continental and remaining domestic ones. Only competitions
 * ESPN actually publishes are listed — an unknown slug returns an empty
 * scoreboard rather than an error, so a typo here would silently contribute
 * nothing, and the test suite asserts every slug resolves.
 */
export const ESPN_SOCCER_LEAGUES: EspnSoccerLeague[] = [
  { slug: "eng.1", name: "Premier League", country: "England" },
  { slug: "esp.1", name: "La Liga", country: "Spain" },
  { slug: "ita.1", name: "Serie A", country: "Italy" },
  { slug: "ger.1", name: "Bundesliga", country: "Germany" },
  { slug: "fra.1", name: "Ligue 1", country: "France" },
  { slug: "uefa.champions", name: "UEFA Champions League", country: "Europe" },
  { slug: "uefa.europa", name: "UEFA Europa League", country: "Europe" },
  { slug: "eng.2", name: "EFL Championship", country: "England" },
  { slug: "ned.1", name: "Eredivisie", country: "Netherlands" },
  { slug: "por.1", name: "Primeira Liga", country: "Portugal" },
  { slug: "tur.1", name: "Süper Lig", country: "Turkey" },
  { slug: "usa.1", name: "MLS", country: "United States" },
  { slug: "mex.1", name: "Liga MX", country: "Mexico" },
  { slug: "bra.1", name: "Brasileirão", country: "Brazil" },
  { slug: "arg.1", name: "Liga Profesional", country: "Argentina" },
  { slug: "afc.champions", name: "AFC Champions League", country: "Asia" },
  { slug: "caf.champions", name: "CAF Champions League", country: "Africa" },
];

/** Look up a league by ESPN slug, or by a name we might have stored. */
/**
 * Look up a covered football league.
 *
 * Football only. Rugby also publishes an `eng.1`, so callers resolving a league
 * from a sport-scoped catalogue must use `sport` to disambiguate rather than
 * matching on the slug alone.
 */
export function findEspnSoccerLeague(idOrSlug?: string | null): EspnSoccerLeague | null {
  if (!idOrSlug) return null;
  const key = idOrSlug.trim().toLowerCase();
  return (
    ESPN_SOCCER_LEAGUES.find((l) => l.slug.toLowerCase() === key) ??
    ESPN_SOCCER_LEAGUES.find((l) => l.name.toLowerCase() === key) ??
    null
  );
}

export function espnScoreboardPath(slug: string, sport: string = 'soccer'): string {
  return `${sport}/${slug}/scoreboard`;
}

/* ----------------------------- normalisation ----------------------------- */

type Dict = Record<string, unknown>;

const asDict = (v: unknown): Dict | null =>
  v && typeof v === "object" && !Array.isArray(v) ? (v as Dict) : null;
const asArray = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const str = (v: unknown): string | undefined =>
  typeof v === "string" && v.trim() ? v.trim() : undefined;
const num = (v: unknown, fallback = 0): number => {
  const n = typeof v === "number" ? v : Number.parseFloat(String(v ?? ""));
  return Number.isFinite(n) ? n : fallback;
};

/**
 * ESPN's status model is richer than ours: a `type.state` of pre/in/post plus a
 * short detail ("HT", "FT", "45'"). Map on the detail first because it is the
 * only field that distinguishes half time from the middle of a half, then fall
 * back to the coarse state.
 */
export function mapEspnStatus(
  status: unknown,
): { status: MatchStatus; state: string; minute: number; displayClock?: string } {
  const s = asDict(status) ?? {};
  const type = asDict(s.type) ?? {};
  const stateName = (str(type.state) ?? "").toLowerCase();
  const detail = str(type.shortDetail) ?? str(type.detail) ?? str(type.description) ?? "";
  const description = str(type.description) ?? detail;
  const clock = typeof s.clock === "number" ? s.clock : num(s.clock, 0);
  const displayClock = str(s.displayClock);

  const compact = detail.trim().toUpperCase();
  const lower = detail.trim().toLowerCase();

  // Half time and full time are unambiguous.
  if (compact === "HT" || /half.?time/.test(lower) && !/first|second/.test(lower)) {
    return { status: "halftime", state: "Half time", minute: 45, displayClock };
  }
  if (compact === "FT" || /full.?time|^ft$/.test(lower)) {
    return { status: "finished", state: "Finished", minute: 90, displayClock };
  }
  if (/postponed/i.test(description)) {
    return { status: "postponed", state: "Postponed", minute: 0, displayClock };
  }
  if (/cancel(l)?ed|abandoned/i.test(description)) {
    return { status: "cancelled", state: "Cancelled", minute: 0, displayClock };
  }
  if (/suspend|interrupt|delay/i.test(description)) {
    return { status: "live", state: description || "Suspended", minute: footballMinute(clock), displayClock };
  }

  if (stateName === "pre") {
    return { status: "upcoming", state: description || "Not started", minute: 0, displayClock };
  }
  if (stateName === "in") {
    // "45'", "90'+6'", "45'+2'" — take the leading number as the minute.
    const minute = /^(\d+)/.test(compact) ? Number.parseInt(compact, 10) : footballMinute(clock);
    return { status: "live", state: description || "In progress", minute, displayClock };
  }
  if (stateName === "post") {
    return { status: "finished", state: description || "Finished", minute: 90, displayClock };
  }

  return { status: "unknown", state: description || "Unknown", minute: 0, displayClock };
}

/** ESPN reports a running clock in seconds; the cards show football minutes. */
function footballMinute(seconds: number): number {
  if (!Number.isFinite(seconds) || seconds <= 0) return 0;
  return Math.min(Math.floor(seconds / 60), 130);
}

/** Pick the competitor on one side and pull the pieces the card needs. */
function competitor(competitors: unknown[], side: "home" | "away") {
  const rows = competitors.map(asDict).filter((c): c is Dict => Boolean(c));
  const chosen = rows.find((c) => str(c.homeAway) === side) ?? rows[side === "home" ? 0 : 1];
  const team = asDict(chosen?.team) ?? {};
  return {
    name: str(team.displayName) ?? str(team.shortDisplayName) ?? str(team.name) ?? "Unknown",
    logo: str(team.logo),
    score: num(chosen?.score, 0),
    id: str(team.id),
  };
}

/**
 * One ESPN event -> one LiveMatch.
 *
 * ESPN nests the game inside `competitions[0]`, and duplicates the date on the
 * event and the competition; prefer the competition's, which is the kick-off.
 */
export function mapEspnEvent(raw: unknown, leagueName?: string): LiveMatch | null {
  const event = asDict(raw);
  if (!event) return null;
  const competition = asDict(asArray(event.competitions)[0]);
  if (!competition) return null;

  const competitors = asArray(competition.competitors);
  if (competitors.length < 2) return null;

  const home = competitor(competitors, "home");
  const away = competitor(competitors, "away");
  if (home.name === "Unknown" && away.name === "Unknown") return null;

  const mapped = mapEspnStatus(competition.status);
  const kickoff = str(competition.date) ?? str(event.date);

  const leagues = asArray(event.league) as unknown[];
  const leagueMeta = asDict(leagues[0]);
  const league =
    leagueName ??
    str(leagueMeta?.name) ??
    str(event.season && asDict(event.season)?.slug) ??
    "Football";

  return {
    // Prefix so an ESPN id can never collide with a Highlightly id in the same
    // list; both providers number their fixtures independently.
    id: `espn-${str(event.id) ?? `${home.name}-${away.name}`}`,
    homeTeam: home.name,
    awayTeam: away.name,
    homeScore: home.score,
    awayScore: away.score,
    minute: mapped.minute,
    status: mapped.status,
    state: mapped.state,
    league,
    leagueId: str(leagueMeta?.id),
    ...(kickoff ? { kickoff } : {}),
    ...(home.logo ? { homeTeamLogo: home.logo } : {}),
    ...(away.logo ? { awayTeamLogo: away.logo } : {}),
  };
}

/**
 * A whole scoreboard payload -> LiveMatchesResponse-shaped data.
 *
 * Returned in the same shape `buildLiveMatchesResponse` produces so callers can
 * treat the two sources interchangeably.
 */
export function mapEspnScoreboard(
  payload: unknown,
  options: { leagueName?: string; timezone?: string } = {},
): { matches: LiveMatch[]; count: number; liveCount: number } {
  const root = asDict(payload);
  const events = asArray(root?.events);

  const seen = new Set<string>();
  const matches: LiveMatch[] = [];
  for (const raw of events) {
    const match = mapEspnEvent(raw, options.leagueName);
    if (!match || seen.has(match.id)) continue;
    seen.add(match.id);
    matches.push(match);
  }

  const order: Record<string, number> = {
    live: 0,
    halftime: 0,
    upcoming: 1,
    unknown: 2,
    postponed: 3,
    cancelled: 4,
    finished: 5,
  };
  matches.sort((a, b) => (order[a.status] ?? 9) - (order[b.status] ?? 9));

  return {
    matches,
    count: matches.length,
    liveCount: matches.filter((m) => m.status === "live" || m.status === "halftime").length,
  };
}

/**
 * Merge ESPN matches into a Highlightly-sourced list without duplication.
 *
 * A fixture present in both is kept from the primary source — Highlightly's
 * record is the one the rest of the app links against (detail pages, lineups,
 * stats) — so ESPN only ever *adds* coverage. Matching is on the team pair,
 * normalised for case and punctuation, because the two providers spell clubs
 * differently ("Man Utd" vs "Manchester United" is a genuine limitation, but
 * exact-name overlap catches the common case and never drops a real match).
 */
export function mergeLiveMatches(primary: LiveMatch[], secondary: LiveMatch[]): LiveMatch[] {
  const key = (m: LiveMatch) =>
    `${normaliseTeam(m.homeTeam)}|${normaliseTeam(m.awayTeam)}`;

  const seen = new Set(primary.map(key));
  const merged = [...primary];
  for (const match of secondary) {
    const k = key(match);
    if (seen.has(k)) continue;
    seen.add(k);
    merged.push(match);
  }

  const order: Record<string, number> = {
    live: 0,
    halftime: 0,
    upcoming: 1,
    unknown: 2,
    postponed: 3,
    cancelled: 4,
    finished: 5,
  };
  merged.sort((a, b) => {
    const diff = (order[a.status] ?? 9) - (order[b.status] ?? 9);
    if (diff !== 0) return diff;
    return String(a.kickoff ?? "").localeCompare(String(b.kickoff ?? ""));
  });
  return merged;
}

function normaliseTeam(name: string): string {
  return name
    .toLowerCase()
    .replace(/\b(fc|afc|cf|sc|ac|club|the)\b/g, "")
    .replace(/[^a-z0-9]/g, "");
}
