// Supabase Edge Function: ESPN's full match catalogue.
//
// The site began with 17 football leagues. This serves ESPN's whole catalogue:
// all 17 sports and every league they publish a scoreboard for. Same
// `LiveMatch` shape the existing cards already render, so no page or component
// had to change — the match chains simply gain coverage.
//
// Routes (all GET):
//   ?sport=basketball                      every league in one sport
//   ?sport=basketball&league=nba           one league
//   ?league=eng.1                          one league, sport inferred
//   ?all=1                                 everything (heavy — see below)
//   ?catalogue=1&refresh=1                 the league list itself
//
// Cost control. ESPN has no bulk scoreboard: one HTTP call per league, so a
// full sweep is ~360 upstream requests. That is why:
//   * leagues that returned no events are remembered for EMPTY_TTL and skipped,
//     which is most of them on any given day, and
//   * concurrent upstream requests are capped, so a sweep cannot open 360
//     sockets at once.
// A first sweep is therefore expensive; every one after it is roughly "only
// the leagues with fixtures today".
//
// Deploy: `supabase functions deploy sports-espn-catalogue --no-verify-jwt`
// Secrets: none — ESPN's site API is public. Optional ALLOWED_ORIGIN.

const SITE_BASE = Deno.env.get("ESPN_SITE_BASE") ?? "https://site.api.espn.com/apis/site/v2/sports";
const CORE_BASE = Deno.env.get("ESPN_CORE_BASE") ?? "https://sports.core.api.espn.com/v2/sports";

const SPORTS = [
  { slug: "soccer", label: "Soccer" },
  { slug: "basketball", label: "Basketball" },
  { slug: "football", label: "American Football" },
  { slug: "baseball", label: "Baseball" },
  { slug: "hockey", label: "Hockey" },
  { slug: "mma", label: "MMA" },
  { slug: "racing", label: "Racing" },
  { slug: "golf", label: "Golf" },
  { slug: "tennis", label: "Tennis" },
  { slug: "rugby", label: "Rugby" },
  { slug: "rugby-league", label: "Rugby League" },
  { slug: "australian-football", label: "Australian Football" },
  { slug: "lacrosse", label: "Lacrosse" },
  { slug: "volleyball", label: "Volleyball" },
  { slug: "water-polo", label: "Water Polo" },
  { slug: "field-hockey", label: "Field Hockey" },
  { slug: "cricket", label: "Cricket" },
];

const CORS_HEADERS = {
  "access-control-allow-origin": Deno.env.get("ALLOWED_ORIGIN") ?? "*",
  "access-control-allow-methods": "GET, OPTIONS",
  "access-control-allow-headers": "authorization, apikey, content-type, x-client-info",
  "access-control-max-age": "86400",
};

const EMPTY_TTL_MS = 10 * 60 * 1000; // a league with no fixtures is rechecked every 10 min
const SCOREBOARD_TTL_MS = 30 * 1000; // a league with fixtures, every 30s
const CONCURRENCY = 8;
const UPSTREAM_TIMEOUT_MS = 12_000;

// ---------------------------------------------------------------------------
// small helpers (mirrors of shared/espn-matches.ts — kept in sync by test)
// ---------------------------------------------------------------------------

const asDict = (v) => (v && typeof v === "object" && !Array.isArray(v) ? v : null);
const asArray = (v) => (Array.isArray(v) ? v : []);
const str = (v) => (typeof v === "string" && v.trim() ? v.trim() : undefined);
const num = (v, fallback = 0) => {
  const n = typeof v === "number" ? v : Number.parseFloat(String(v ?? ""));
  return Number.isFinite(n) ? n : fallback;
};

function footballMinute(seconds) {
  if (!Number.isFinite(seconds) || seconds <= 0) return 0;
  return Math.min(Math.floor(seconds / 60), 130);
}

/**
 * Map ESPN's status block.
 *
 * `type.state` alone is pre/in/post, which cannot tell half time from mid-half,
 * so `shortDetail` is read first ("HT", "FT", "58'", "90'+6'"). Non-football
 * sports use "Q3 04:21" and "Final", which the same field carries.
 */
function mapStatus(status) {
  const s = asDict(status) ?? {};
  const type = asDict(s.type) ?? {};
  const stateName = (str(type.state) ?? "").toLowerCase();
  const detail = str(type.shortDetail) ?? str(type.detail) ?? str(type.description) ?? "";
  const description = str(type.description) ?? detail;
  const clock = typeof s.clock === "number" ? s.clock : num(s.clock, 0);
  const displayClock = str(s.displayClock);

  const compact = detail.trim().toUpperCase();
  const lower = detail.trim().toLowerCase();

  if (compact === "HT" || (/half.?time/.test(lower) && !/first|second/.test(lower))) {
    return { status: "halftime", state: "Half time", minute: 45, displayClock, detail };
  }
  if (compact === "FT" || /full.?time|^ft$/.test(lower)) {
    return { status: "finished", state: "Finished", minute: 90, displayClock, detail };
  }
  if (/postponed/i.test(description)) {
    return { status: "postponed", state: "Postponed", minute: 0, displayClock, detail };
  }
  if (/cancel(l)?ed|abandoned/i.test(description)) {
    return { status: "cancelled", state: "Cancelled", minute: 0, displayClock, detail };
  }
  if (/suspend|interrupt|delay/i.test(description)) {
    return { status: "live", state: description || "Suspended", minute: footballMinute(clock), displayClock, detail };
  }
  if (stateName === "pre") {
    return { status: "upcoming", state: description || "Not started", minute: 0, displayClock, detail };
  }
  if (stateName === "in") {
    const minute = /^(\d+)/.test(compact) ? Number.parseInt(compact, 10) : footballMinute(clock);
    return { status: "live", state: description || "In progress", minute, displayClock, detail };
  }
  if (stateName === "post") {
    return { status: "finished", state: description || "Finished", minute: 90, displayClock, detail };
  }
  return { status: "unknown", state: description || "Unknown", minute: 0, displayClock, detail };
}

function competitor(competitors, side) {
  const rows = competitors.map(asDict).filter(Boolean);
  const chosen = rows.find((c) => str(c.homeAway) === side) ?? rows[side === "home" ? 0 : 1];
  const team = asDict(chosen?.team) ?? {};
  return {
    name: str(team.displayName) ?? str(team.shortDisplayName) ?? str(team.name) ?? "Unknown",
    logo: str(team.logo),
    score: num(chosen?.score, 0),
  };
}

function mapEvent(raw, leagueName, sport) {
  const event = asDict(raw);
  if (!event) return null;
  const competition = asDict(asArray(event.competitions)[0]);
  if (!competition) return null;

  const competitors = asArray(competition.competitors);
  if (competitors.length < 2) return null;

  const home = competitor(competitors, "home");
  const away = competitor(competitors, "away");
  if (home.name === "Unknown" && away.name === "Unknown") return null;

  const mapped = mapStatus(competition.status);
  const kickoff = str(competition.date) ?? str(event.date);
  const leagueMeta = asDict(asArray(event.league)[0]);

  return {
    // Prefix so an ESPN id can never collide with a Highlightly id, and a
    // sport prefix so the same numeric id in two sports cannot either.
    id: `espn-${sport}-${str(event.id) ?? `${home.name}-${away.name}`}`,
    homeTeam: home.name,
    awayTeam: away.name,
    homeScore: home.score,
    awayScore: away.score,
    minute: mapped.minute,
    status: mapped.status,
    state: mapped.state,
    league: leagueName ?? str(leagueMeta?.name) ?? "Unknown",
    leagueId: str(leagueMeta?.id),
    ...(mapped.detail ? { clock: mapped.detail } : {}),
    ...(kickoff ? { kickoff } : {}),
    ...(home.logo ? { homeTeamLogo: home.logo } : {}),
    ...(away.logo ? { awayTeamLogo: away.logo } : {}),
  };
}

function mapScoreboard(payload, leagueName, sport) {
  const root = asDict(payload);
  const seen = new Set();
  const matches = [];
  for (const raw of asArray(root?.events)) {
    const match = mapEvent(raw, leagueName, sport);
    if (!match || seen.has(match.id)) continue;
    seen.add(match.id);
    matches.push(match);
  }

  const order = { live: 0, halftime: 0, upcoming: 1, unknown: 2, postponed: 3, cancelled: 4, finished: 5 };
  matches.sort((a, b) => (order[a.status] ?? 9) - (order[b.status] ?? 9));

  return { matches, liveCount: matches.filter((m) => m.status === "live" || m.status === "halftime").length };
}

function leagueNameFromPayload(payload, fallback) {
  const leagues = asArray(asDict(payload)?.leagues);
  const first = asDict(leagues[0]);
  return str(first?.name) ?? str(first?.shortName) ?? fallback;
}

// ---------------------------------------------------------------------------
// caches — module scope, so they survive between requests on a warm isolate
// ---------------------------------------------------------------------------

/** leagueKey -> { matches, liveCount, name, at } */
const scoreCache = new Map();
/** leagueKey -> timestamp when it was found to have no events */
const emptyAt = new Map();
/** { leagues, failed, at } | null */
let catalogueCache = null;

const leagueKey = (sport, slug) => `${sport}/${slug}`;

async function fetchJson(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), UPSTREAM_TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      headers: {
        accept: "application/json",
        "user-agent": "todayscores/1.0 (+https://todayscores.hyper.co.ke)",
      },
      signal: controller.signal,
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

/** Run `worker` over `items` with at most `limit` in flight. */
async function mapLimit(items, limit, worker) {
  const results = new Array(items.length);
  let next = 0;
  const runners = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (true) {
      const i = next++;
      if (i >= items.length) return;
      results[i] = await worker(items[i], i);
    }
  });
  await Promise.all(runners);
  return results;
}

async function discoverCatalogue(force) {
  if (!force && catalogueCache && Date.now() - catalogueCache.at < 6 * 60 * 60 * 1000) {
    return catalogueCache;
  }

  const perSport = await mapLimit(SPORTS, 6, async (sport) => {
    try {
      const payload = await fetchJson(`${CORE_BASE}/${sport.slug}/leagues?limit=1000`);
      const leagues = [];
      for (const item of asArray(asDict(payload)?.items)) {
        const ref = str(asDict(item)?.$ref);
        const slug = ref?.split("/leagues/")[1]?.split("?")[0];
        if (slug) leagues.push({ sport: sport.slug, slug, name: slug });
      }
      return { sport: sport.slug, leagues, ok: true };
    } catch {
      return { sport: sport.slug, leagues: [], ok: false };
    }
  });

  const result = {
    leagues: perSport.flatMap((r) => r.leagues),
    failed: perSport.filter((r) => !r.ok).map((r) => r.sport),
    at: Date.now(),
  };
  // Only remember a sweep that actually found something; a total outage must
  // not be cached into a permanently empty catalogue.
  if (result.leagues.length > 0) catalogueCache = result;
  return result;
}

/**
 * `explicit` marks a request for one named league. The empty-league
 * short-circuit makes a 360-league sweep affordable, but it must not swallow a
 * direct question: answering "no matches" without asking ESPN about a league
 * the caller named would hide a league that has come into season.
 */
async function scoreboardFor(sport, slug, explicit = false) {
  const key = leagueKey(sport, slug);
  const now = Date.now();

  const cached = scoreCache.get(key);
  if (cached && now - cached.at < (cached.matches.length ? SCOREBOARD_TTL_MS : EMPTY_TTL_MS)) {
    return cached;
  }
  const emptySince = emptyAt.get(key);
  if (!explicit && emptySince && now - emptySince < EMPTY_TTL_MS) {
    return { matches: [], liveCount: 0, name: slug, at: emptySince };
  }

  try {
    const payload = await fetchJson(`${SITE_BASE}/${sport}/${slug}/scoreboard`);
    const name = leagueNameFromPayload(payload, slug);
    const mapped = mapScoreboard(payload, name, sport);
    const entry = { ...mapped, name, at: now };
    scoreCache.set(key, entry);
    if (mapped.matches.length === 0) emptyAt.set(key, now);
    else emptyAt.delete(key);
    return entry;
  } catch (err) {
    // Serve a slightly stale copy rather than nothing; a live league blinking
    // out because of one timeout is worse than a score a minute old.
    if (cached) return cached;
    return { matches: [], liveCount: 0, name: slug, at: now, error: String(err?.message ?? err) };
  }
}

// ---------------------------------------------------------------------------
// handler
// ---------------------------------------------------------------------------

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...CORS_HEADERS,
      "content-type": "application/json; charset=utf-8",
      "cache-control": "public, max-age=30, s-maxage=30",
    },
  });
}

async function serve(req) {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS_HEADERS });
  if (req.method !== "GET") return json({ error: "Method not allowed", code: "BAD_REQUEST" }, 405);

  const url = new URL(req.url);
  const wantsCatalogue = url.searchParams.get("catalogue") === "1";
  const wantsAll = url.searchParams.get("all") === "1";
  const sportParam = (url.searchParams.get("sport") ?? "").trim().toLowerCase();
  const leagueParam = (url.searchParams.get("league") ?? "").trim();
  const force = url.searchParams.get("refresh") === "1";

  // ---- the catalogue itself ----
  if (wantsCatalogue) {
    const { leagues, failed } = await discoverCatalogue(force);
    return json({
      leagues,
      count: leagues.length,
      sports: SPORTS,
      ...(failed.length ? { failed } : {}),
      via: "espn",
    });
  }

  // ---- one named league ----
  if (leagueParam && !wantsAll) {
    let sport = sportParam;
    if (!sport) {
      // Infer the sport so `?league=eng.1` keeps working. A slug could exist in
      // several sports, so prefer soccer when several match and report which
      // sport was chosen rather than guessing silently.
      const { leagues } = await discoverCatalogue(false);
      const hits = leagues.filter((l) => l.slug === leagueParam);
      const picked = hits.find((l) => l.sport === "soccer") ?? hits[0];
      if (!picked) {
        return json(
          { error: `Unknown ESPN league "${leagueParam}"`, code: "BAD_REQUEST", hint: "pass ?sport= to disambiguate" },
          400,
        );
      }
      sport = picked.sport;
    }
    const entry = await scoreboardFor(sport, leagueParam, true);
    return json({
      sport,
      league: { sport, slug: leagueParam, name: entry.name },
      matches: entry.matches,
      count: entry.matches.length,
      liveCount: entry.liveCount,
      ...(entry.error ? { detail: entry.error } : {}),
      via: "espn",
    });
  }

  // ---- every league in one sport ----
  if (sportParam && !wantsAll) {
    if (!SPORTS.some((s) => s.slug === sportParam)) {
      return json(
        { error: `Unknown ESPN sport "${sportParam}"`, supported: SPORTS.map((s) => s.slug), code: "BAD_REQUEST" },
        400,
      );
    }
    const { leagues } = await discoverCatalogue(false);
    const forSport = leagues.filter((l) => l.sport === sportParam);
    const entries = await mapLimit(forSport, CONCURRENCY, (l) => scoreboardFor(l.sport, l.slug));
    const matches = entries.flatMap((e) => e.matches);
    const failed = forSport.filter((_, i) => entries[i].error).map((l) => l.slug);
    return json({
      sport: sportParam,
      leagues: forSport.length,
      matches,
      count: matches.length,
      liveCount: matches.filter((m) => m.status === "live" || m.status === "halftime").length,
      ...(failed.length ? { failed } : {}),
      via: "espn",
    });
  }

  // ---- everything ----
  const { leagues, failed: catalogueFailed } = await discoverCatalogue(false);
  if (leagues.length === 0) {
    return json({ error: "ESPN catalogue is unavailable right now", code: "ESPN_UNAVAILABLE" }, 502);
  }

  const entries = await mapLimit(leagues, CONCURRENCY, (l) => scoreboardFor(l.sport, l.slug));
  const matches = entries.flatMap((e) => e.matches);
  const failed = leagues.filter((_, i) => entries[i].error).map((l) => leagueKey(l.sport, l.slug));

  if (matches.length === 0 && failed.length === leagues.length) {
    return json({ error: "ESPN scores are unavailable right now", code: "ESPN_UNAVAILABLE" }, 502);
  }

  return json({
    matches,
    count: matches.length,
    liveCount: matches.filter((m) => m.status === "live" || m.status === "halftime").length,
    leagues: leagues.length,
    sports: [...new Set(leagues.map((l) => l.sport))].length,
    ...(failed.length ? { failed } : {}),
    ...(catalogueFailed.length ? { catalogueFailed } : {}),
    via: "espn",
  });
}

Deno.serve(serve);
