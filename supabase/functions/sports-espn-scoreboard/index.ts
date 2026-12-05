// Supabase Edge Function: ESPN football scoreboards.
//
// An ADDITIONAL football source, not a replacement. The Highlightly relays
// (sports-relay, sports-basketball, sports-american-football) are untouched and
// stay first in every chain. This function exists so that when Highlightly is
// over quota or unreachable the site still has football to show, mapped into
// the same `LiveMatch` shape the cards already render.
//
// Routes (all GET):
//   ?league=eng.1&dates=20261205     one league
//   ?all=1                           every covered league, merged
//
// Deploy: `supabase functions deploy sports-espn-scoreboard --no-verify-jwt`
// Secrets: none — ESPN's site API is public. Optional ALLOWED_ORIGIN.
//
// The mapping mirrors shared/espn-matches.ts. Supabase bundles from the
// functions folder and cannot import shared/, so the logic is duplicated here
// deliberately; a test asserts the two produce identical output.

const ESPN_BASE = "https://site.api.espn.com/apis/site/v2/sports";

const LEAGUES = [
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

const CORS_HEADERS: Record<string, string> = {
  "access-control-allow-origin": Deno.env.get("ALLOWED_ORIGIN") ?? "*",
  "access-control-allow-methods": "GET, OPTIONS",
  "access-control-allow-headers": "authorization, apikey, content-type, x-client-info",
  "access-control-max-age": "86400",
};

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...CORS_HEADERS,
      "content-type": "application/json; charset=utf-8",
      // Scores move by the minute during a match.
      "cache-control": "public, max-age=30, s-maxage=30",
    },
  });
}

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

function footballMinute(seconds: number): number {
  if (!Number.isFinite(seconds) || seconds <= 0) return 0;
  return Math.min(Math.floor(seconds / 60), 130);
}

function mapStatus(status: unknown) {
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
    const minute = /^(\d+)/.test(compact) ? Number.parseInt(compact, 10) : footballMinute(clock);
    return { status: "live", state: description || "In progress", minute, displayClock };
  }
  if (stateName === "post") {
    return { status: "finished", state: description || "Finished", minute: 90, displayClock };
  }
  return { status: "unknown", state: description || "Unknown", minute: 0, displayClock };
}

function competitor(competitors: unknown[], side: "home" | "away") {
  const rows = competitors.map(asDict).filter((c): c is Dict => Boolean(c));
  const chosen = rows.find((c) => str(c.homeAway) === side) ?? rows[side === "home" ? 0 : 1];
  const team = asDict(chosen?.team) ?? {};
  return {
    name: str(team.displayName) ?? str(team.shortDisplayName) ?? str(team.name) ?? "Unknown",
    logo: str(team.logo),
    score: num(chosen?.score, 0),
  };
}

function mapEvent(raw: unknown, leagueName?: string) {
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
    // Prefix so an ESPN id can never collide with a Highlightly id in the
    // same list; both providers number their fixtures independently.
    id: `espn-${str(event.id) ?? `${home.name}-${away.name}`}`,
    homeTeam: home.name,
    awayTeam: away.name,
    homeScore: home.score,
    awayScore: away.score,
    minute: mapped.minute,
    status: mapped.status,
    state: mapped.state,
    league: leagueName ?? str(leagueMeta?.name) ?? "Football",
    leagueId: str(leagueMeta?.id),
    ...(kickoff ? { kickoff } : {}),
    ...(home.logo ? { homeTeamLogo: home.logo } : {}),
    ...(away.logo ? { awayTeamLogo: away.logo } : {}),
  };
}

function mapScoreboard(payload: unknown, leagueName?: string) {
  const root = asDict(payload);
  const seen = new Set<string>();
  const matches: ReturnType<typeof mapEvent>[] = [];
  for (const raw of asArray(root?.events)) {
    const match = mapEvent(raw, leagueName);
    if (!match || seen.has(match.id)) continue;
    seen.add(match.id);
    matches.push(match);
  }

  const order: Record<string, number> = {
    live: 0, halftime: 0, upcoming: 1, unknown: 2, postponed: 3, cancelled: 4, finished: 5,
  };
  matches.sort((a, b) => (order[a!.status] ?? 9) - (order[b!.status] ?? 9));

  return {
    matches,
    count: matches.length,
    liveCount: matches.filter((m) => m!.status === "live" || m!.status === "halftime").length,
  };
}

async function getScoreboard(slug: string, dates?: string): Promise<unknown> {
  const query = dates ? `?dates=${encodeURIComponent(dates)}` : "";
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10_000);
  try {
    const res = await fetch(`${ESPN_BASE}/soccer/${slug}/scoreboard${query}`, {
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

function isoDates(value: string | null): string | undefined {
  const raw = (value ?? "").trim();
  if (!raw) return undefined;
  if (/^\d{8}$/.test(raw)) return raw;
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw.replace(/-/g, "");
  return undefined;
}

async function serve(req: Request): Promise<Response> {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS_HEADERS });
  if (req.method !== "GET") return json({ error: "Method not allowed", code: "BAD_REQUEST" }, 405);

  const url = new URL(req.url);
  const dates = isoDates(url.searchParams.get("dates") ?? url.searchParams.get("date"));
  const wantsAll = url.searchParams.get("all") === "1";

  if (!wantsAll) {
    const slug = (url.searchParams.get("league") ?? "").trim();
    const league = LEAGUES.find((l) => l.slug === slug);
    if (!league) {
      return json(
        {
          error: `Unknown ESPN league "${slug}"`,
          supported: LEAGUES.map((l) => l.slug),
          code: "BAD_REQUEST",
        },
        400,
      );
    }
    try {
      const mapped = mapScoreboard(await getScoreboard(league.slug, dates), league.name);
      return json({ ...mapped, league, via: "espn" });
    } catch (err) {
      return json(
        {
          error: "ESPN scores are unavailable right now",
          detail: (err as Error)?.message,
          code: "ESPN_UNAVAILABLE",
        },
        502,
      );
    }
  }

  // All leagues. One league failing must not empty the response — partial
  // coverage is the entire point of this source.
  const results = await Promise.all(
    LEAGUES.map(async (league) => {
      try {
        const mapped = mapScoreboard(await getScoreboard(league.slug, dates), league.name);
        return { league: league.slug, matches: mapped.matches, ok: true };
      } catch {
        return { league: league.slug, matches: [], ok: false };
      }
    }),
  );

  const matches = results.flatMap((r) => r.matches);
  const failed = results.filter((r) => !r.ok).map((r) => r.league);

  if (matches.length === 0 && failed.length === LEAGUES.length) {
    return json({ error: "ESPN scores are unavailable right now", code: "ESPN_UNAVAILABLE" }, 502);
  }

  return json({
    matches,
    count: matches.length,
    liveCount: matches.filter((m) => m!.status === "live" || m!.status === "halftime").length,
    leagues: results.map((r) => r.league),
    ...(failed.length ? { failed } : {}),
    via: "espn",
  });
}

Deno.serve(serve);
