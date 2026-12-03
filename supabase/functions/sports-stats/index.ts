// Supabase Edge Function: match statistics + player box score relay.
//
// Companion to `sports-relay` and `sports-match`. Kept separate so 30 KB of
// verified match/lineup code is never redeployed just to ship statistics.
//
// Routes (all GET):
//   ?matchId=<id>                      -> team statistics rows
//   ?matchId=<id>&route=box-score      -> per-player box score
//
// Deployed as `sports-stats-v2` (see SERVER: SUPABASE_STATS_RELAY_FUNCTION).
// Deploy: `supabase functions deploy sports-stats-v2 --no-verify-jwt`
// Secrets: HIGHLIGHTLY_API_KEY (or SPORTS_API_KEY).

const SPORTS_API_BASE_URL = "https://sports.highlightly.net";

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
      // Statistics refresh every 5 minutes; 60s of CDN caching is safe and
      // keeps live panels responsive without hammering the provider.
      "cache-control": "public, max-age=60, s-maxage=60",
    },
  });
}

async function callUpstream<T>(path: string): Promise<{ ok: boolean; status: number; data?: T; error?: string }> {
  const key = (Deno.env.get("HIGHLIGHTLY_API_KEY") ?? Deno.env.get("SPORTS_API_KEY") ?? "").trim();
  if (!key) return { ok: false, status: 0, error: "HIGHLIGHTLY_API_KEY is not configured on the relay" };

  const headers: Record<string, string> = { "x-rapidapi-key": key, accept: "application/json" };
  const host = Deno.env.get("SPORTS_API_HOST");
  if (host) headers["x-rapidapi-host"] = host;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12_000);
  try {
    const res = await fetch(`${SPORTS_API_BASE_URL}${path}`, { headers, signal: controller.signal });
    if (!res.ok) {
      const detail = (await res.text()).slice(0, 300);
      return { ok: false, status: res.status, error: `Sports API returned HTTP ${res.status}: ${detail}` };
    }
    return { ok: true, status: res.status, data: (await res.json()) as T };
  } catch (err) {
    return { ok: false, status: 0, error: `Relay could not reach the sports API (${(err as Error)?.name || "network error"})` };
  } finally {
    clearTimeout(timer);
  }
}

function failure(status: number, error: string) {
  if (status === 401 || status === 403) return { error: "Sports API rejected the relay's credentials", code: "UPSTREAM_UNAUTHORIZED", upstreamStatus: status };
  if (status === 429) return { error: "Sports API rate limit reached", code: "UPSTREAM_RATE_LIMITED", upstreamStatus: status };
  if (status === 0) return { error, code: "UPSTREAM_UNREACHABLE" };
  return { error, code: "UPSTREAM_ERROR", upstreamStatus: status };
}

/* ------------------------- match statistics ------------------------- */

const STAT_DEFS: Array<{ key: string; label: string; unit: string; aliases: string[] }> = [
  { key: "possession", label: "Possession", unit: "percent", aliases: ["possession", "ball possession"] },
  { key: "shotsOnTarget", label: "Shots on target", unit: "count", aliases: ["shots on target", "shots on goal"] },
  { key: "shotsOffTarget", label: "Shots off target", unit: "count", aliases: ["shots off target"] },
  { key: "blockedShots", label: "Blocked shots", unit: "count", aliases: ["blocked shots", "shots blocked"] },
  { key: "shotsTotal", label: "Total shots", unit: "count", aliases: ["total shots", "shots", "shots total"] },
  { key: "shotsAccuracy", label: "Shot accuracy", unit: "percent", aliases: ["shots accuracy", "shot accuracy"] },
  { key: "bigChancesCreated", label: "Big chances created", unit: "count", aliases: ["big chances created", "big chances"] },
  { key: "corners", label: "Corners", unit: "count", aliases: ["corners", "corner kicks"] },
  { key: "offsides", label: "Offsides", unit: "count", aliases: ["offsides", "offside"] },
  { key: "fouls", label: "Fouls", unit: "count", aliases: ["fouls", "fouls committed"] },
  { key: "yellowCards", label: "Yellow cards", unit: "count", aliases: ["yellow cards", "yellow card"] },
  { key: "redCards", label: "Red cards", unit: "count", aliases: ["red cards", "red card"] },
  { key: "passesTotal", label: "Passes attempted", unit: "count", aliases: ["passes", "passes total", "total passes"] },
  { key: "passesCompleted", label: "Passes completed", unit: "count", aliases: ["passes completed", "completed passes", "accurate passes", "successful passes", "passes successful", "pass completed"] },
  { key: "passesAccuracy", label: "Pass accuracy", unit: "percent", aliases: ["passes accuracy", "pass accuracy", "passing accuracy"] },
  { key: "keyPasses", label: "Key passes", unit: "count", aliases: ["key passes", "keypasses"] },
  { key: "crosses", label: "Crosses", unit: "count", aliases: ["crosses", "cross"] },
  { key: "expectedGoals", label: "Expected goals (xG)", unit: "decimal", aliases: ["expected goals", "xg"] },
  { key: "expectedAssists", label: "Expected assists (xA)", unit: "decimal", aliases: ["expected assists", "xa"] },
  { key: "tackles", label: "Tackles", unit: "count", aliases: ["tackles", "tackles total"] },
  { key: "interceptions", label: "Interceptions", unit: "count", aliases: ["interceptions"] },
  { key: "clearances", label: "Clearances", unit: "count", aliases: ["clearances"] },
  { key: "aerialDuels", label: "Aerial duels won", unit: "count", aliases: ["aerial duels", "aerials won", "aerial duels won"] },
  { key: "dribbles", label: "Successful dribbles", unit: "count", aliases: ["dribbles", "successful dribbles"] },
  { key: "saves", label: "Goalkeeper saves", unit: "count", aliases: ["goalkeeper saves", "saves"] },
  { key: "throwIns", label: "Throw-ins", unit: "count", aliases: ["throw-ins", "throw ins", "throwins"] },
  { key: "freeKicks", label: "Free kicks", unit: "count", aliases: ["free kicks", "freekicks"] },
  { key: "goalKicks", label: "Goal kicks", unit: "count", aliases: ["goal kicks", "goalkicks"] },
];

function statKeyFor(label: string): { key: string; unit: string } | null {
  const norm = label.trim().toLowerCase().replace(/\s+/g, " ");
  for (const def of STAT_DEFS) {
    if (def.aliases.includes(norm)) return { key: def.key, unit: def.unit };
  }
  return null;
}

/**
 * Provider percentages are inconsistent: possession arrives as a 0-1 fraction
 * while rates such as shot accuracy arrive already multiplied. Only values that
 * are unambiguously fractions are scaled, so a genuine 1% is left untouched.
 */
function toPercent(value: number): { value: number; scaled: boolean } {
  if (Number.isFinite(value) && value > 0 && value < 1) {
    return { value: Math.round(value * 1000) / 10, scaled: true };
  }
  return { value: Math.round(value * 10) / 10, scaled: false };
}

function numericValue(value: unknown): number | null {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value === "string") {
    const parsed = Number.parseFloat(value.replace("%", "").trim());
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function readStat(items: any[] | undefined, matcher: (label: string) => boolean): number | null {
  for (const item of items || []) {
    const label = String(item?.displayName ?? "");
    if (!label) continue;
    const numeric = numericValue(item.value);
    if (numeric == null) continue;
    if (matcher(label)) return numeric;
  }
  return null;
}

function teamLabel(raw: any, fallback: string): { id?: string; name: string; logo?: string } {
  const name = raw?.name || raw?.teamName || raw?.fullName || raw?.title || fallback;
  return { id: raw?.id != null ? String(raw.id) : undefined, name, logo: raw?.logo };
}

function buildStatistics(
  matchId: string,
  payload: unknown,
  via: string,
  names?: { home?: string; away?: string },
) {
  const sides = extractStatisticsSides(payload);
  if (!sides.length) return null;
  const homeSide: any = sides[0];
  const awaySide: any = sides[1] || sides[0];
  const rows: any[] = [];
  const seen = new Set<string>();

  for (const def of STAT_DEFS) {
    const homeRaw = readStat(homeSide.statistics, (l) => statKeyFor(l)?.key === def.key);
    const awayRaw = readStat(awaySide.statistics, (l) => statKeyFor(l)?.key === def.key);
    if (homeRaw == null && awayRaw == null) continue;
    if (def.key === "shotsTotal" && (seen.has("shotsOnTarget") || seen.has("shotsOffTarget"))) continue;
    let home = homeRaw ?? 0;
    let away = awayRaw ?? 0;
    let scaled = false;
    if (def.unit === "percent") {
      const h = toPercent(home);
      const a = toPercent(away);
      home = h.value; away = a.value; scaled = h.scaled || a.scaled;
    }
    rows.push({ key: def.key, label: def.label, home, away, unit: def.unit, ...(scaled ? { scaled } : {}) });
    seen.add(def.key);
  }

  if (!seen.has("shotsTotal")) {
    const onTarget = rows.find((r) => r.key === "shotsOnTarget");
    const offTarget = rows.find((r) => r.key === "shotsOffTarget");
    const blocked = rows.find((r) => r.key === "blockedShots");
    if (onTarget || offTarget || blocked) {
      rows.push({
        key: "shotsTotal", label: "Total shots",
        home: (onTarget?.home ?? 0) + (offTarget?.home ?? 0) + (blocked?.home ?? 0),
        away: (onTarget?.away ?? 0) + (offTarget?.away ?? 0) + (blocked?.away ?? 0),
        unit: "count", derived: true,
      });
    }
  }

  if (!seen.has("shotsAccuracy")) {
    const onTarget = rows.find((r) => r.key === "shotsOnTarget");
    const total = rows.find((r) => r.key === "shotsTotal");
    if (onTarget && total && (total.home > 0 || total.away > 0)) {
      const acc = (on: number, all: number) => (all > 0 ? Math.round((on / all) * 1000) / 10 : 0);
      rows.push({ key: "shotsAccuracy", label: "Shot accuracy", home: acc(onTarget.home, total.home), away: acc(onTarget.away, total.away), unit: "percent", derived: true });
    }
  }

  // Pass accuracy and passes completed are each derivable from the other pair.
  const rowFor = (key: string) => rows.find((r) => r.key === key);
  if (!rowFor("passesAccuracy")) {
    const attempts = rowFor("passesTotal");
    const completed = rowFor("passesCompleted");
    if (attempts && completed && (attempts.home > 0 || attempts.away > 0)) {
      const pct = (done: number, all: number) => (all > 0 ? Math.round((done / all) * 1000) / 10 : 0);
      rows.push({
        key: "passesAccuracy", label: "Pass accuracy",
        home: pct(completed.home, attempts.home),
        away: pct(completed.away, attempts.away),
        unit: "percent", derived: true,
      });
    }
  }
  if (!rowFor("passesCompleted")) {
    const attempts = rowFor("passesTotal");
    const accuracy = rowFor("passesAccuracy");
    if (attempts && accuracy) {
      rows.push({
        key: "passesCompleted", label: "Passes completed",
        home: Math.round((attempts.home * accuracy.home) / 100),
        away: Math.round((attempts.away * accuracy.away) / 100),
        unit: "count", derived: true,
      });
    }
  }

  const order = STAT_DEFS.map((d) => d.key);
  rows.sort((a, b) => {
    const ai = order.indexOf(a.key); const bi = order.indexOf(b.key);
    return (ai < 0 ? 99 : ai) - (bi < 0 ? 99 : bi);
  });

  return {
    matchId,
    teams: {
      home: teamLabel(homeSide.team, names?.home || "Home"),
      away: teamLabel(awaySide.team, names?.away || "Away"),
    },
    rows,
    updatedAt: new Date().toISOString(),
    via,
  };
}

function extractStatisticsSides(payload: unknown): any[] {
  if (!payload) return [];
  if (Array.isArray(payload)) {
    return payload.some((e) => e && typeof e === "object" && "statistics" in e) ? payload : [];
  }
  const obj = payload as any;
  if (obj.data) return extractStatisticsSides(obj.data);
  if (Array.isArray(obj.statistics)) return [obj];
  return [];
}

/* --------------------------- player box score --------------------------- */

const BOX_LABELS: Record<string, string> = {
  goalsScored: "Goals", goalsSaved: "Saves", goalsConceded: "Goals conceded", assists: "Assists",
  dribblesTotal: "Dribbles attempted", dribblesSuccessful: "Dribbles completed", dribblesFailed: "Dribbles failed",
  dribbleSuccessRate: "Dribble success", fouledByOthers: "Fouled", fouledOthers: "Fouls committed",
  tacklesTotal: "Tackles", interceptionsTotal: "Interceptions", duelsTotal: "Duels", duelsWon: "Duels won",
  duelsLost: "Duels lost", duelSuccessRate: "Duel success", cardsRed: "Red cards", cardsYellow: "Yellow cards",
  cardsSecondYellow: "Second yellow", passesAccuracy: "Pass accuracy", passesSuccessful: "Passes completed",
  passesFailed: "Passes failed", passesTotal: "Passes attempted", passesKey: "Key passes",
  penaltiesScored: "Penalties scored", penaltiesMissed: "Penalties missed", penaltiesTotal: "Penalties taken",
  penaltiesAccuracy: "Penalty accuracy", shotsOnTarget: "Shots on target", shotsOffTarget: "Shots off target",
  shotsTotal: "Shots", shotsAccuracy: "Shot accuracy", expectedGoals: "Expected goals",
  expectedAssists: "Expected assists", expectedGoalsOnTarget: "xG on target",
  expectedGoalsOnTargetConceded: "xGOT conceded", expectedGoalsPrevented: "Goals prevented",
};

const PROMOTED = ["goalsScored", "assists", "shotsOnTarget", "shotsTotal", "passesTotal", "passesSuccessful",
  "passesKey", "tacklesTotal", "interceptionsTotal", "duelsWon", "duelsTotal", "dribblesSuccessful",
  "fouledOthers", "fouledByOthers", "cardsYellow", "cardsRed", "goalsSaved"];

function parseRate(value: unknown): number | undefined {
  if (value == null) return undefined;
  if (typeof value === "number") return Number.isFinite(value) ? value : undefined;
  const numeric = Number.parseFloat(String(value).replace("%", "").trim());
  return Number.isFinite(numeric) ? numeric : undefined;
}

function mapBoxPlayer(raw: any) {
  const stats = raw.statistics || {};
  const extra: any[] = [];
  for (const [key, label] of Object.entries(BOX_LABELS)) {
    if (PROMOTED.includes(key)) continue;
    const value = stats[key];
    if (value == null) continue;
    const isRate = typeof value === "string";
    const numeric = isRate ? parseRate(value) : value;
    if (numeric == null) continue;
    extra.push({ key, label, value: numeric, ...(isRate ? { isRate: true, display: String(value) } : {}) });
  }
  return {
    id: raw.id,
    name: raw.name || "Unknown",
    fullName: raw.fullName,
    logo: raw.logo,
    matchRating: parseRate(raw.matchRating),
    shirtNumber: raw.shirtNumber,
    isCaptain: Boolean(raw.isCaptain),
    position: raw.position || "Unknown",
    minutesPlayed: raw.minutesPlayed ?? 0,
    isSubstitute: Boolean(raw.isSubstitute),
    offsides: raw.offsides ?? 0,
    goals: stats.goalsScored ?? 0,
    assists: stats.assists ?? 0,
    shotsOnTarget: stats.shotsOnTarget ?? 0,
    shotsTotal: stats.shotsTotal ?? 0,
    passesTotal: stats.passesTotal ?? 0,
    passesCompleted: stats.passesSuccessful ?? 0,
    passAccuracy: parseRate(stats.passesAccuracy),
    keyPasses: stats.passesKey ?? 0,
    tackles: stats.tacklesTotal ?? 0,
    interceptions: stats.interceptionsTotal ?? 0,
    duelsWon: stats.duelsWon ?? 0,
    duelsTotal: stats.duelsTotal ?? 0,
    dribblesSuccessful: stats.dribblesSuccessful ?? 0,
    foulsCommitted: stats.fouledOthers ?? 0,
    foulsWon: stats.fouledByOthers ?? 0,
    yellowCards: stats.cardsYellow ?? 0,
    redCards: Math.max(stats.cardsRed ?? 0, (stats.cardsSecondYellow ?? 0) > 0 ? 1 : 0),
    saves: stats.goalsSaved ?? 0,
    ...(typeof stats.expectedGoals === "number" ? { expectedGoals: stats.expectedGoals } : {}),
    ...(typeof stats.expectedAssists === "number" ? { expectedAssists: stats.expectedAssists } : {}),
    extra,
  };
}

function mapBoxTeam(raw: any, name?: string) {
  if (!raw || (!raw.name && !raw.players?.length)) return null;
  const players = (raw.players || [])
    .filter((p: any) => p && (p.name || p.id != null))
    .map(mapBoxPlayer)
    .sort((a: any, b: any) => {
      if (a.isSubstitute !== b.isSubstitute) return a.isSubstitute ? 1 : -1;
      if (b.minutesPlayed !== a.minutesPlayed) return b.minutesPlayed - a.minutesPlayed;
      return (a.shirtNumber ?? 99) - (b.shirtNumber ?? 99);
    });
  return { id: raw.id != null ? String(raw.id) : undefined, name: raw.name || name || "Unknown", logo: raw.logo, players };
}

function buildBoxScore(
  matchId: string,
  payload: unknown,
  via: string,
  names?: { home?: string; away?: string },
) {
  const teams = extractBoxTeams(payload);
  if (!teams.length) return null;
  const home = mapBoxTeam(teams[0], names?.home);
  const away = mapBoxTeam(teams[1], names?.away);
  if (!home && !away) return null;
  // A box score with no players at all would hide a snapshot that has them.
  if (!(home?.players.length || away?.players.length)) return null;
  return { matchId, home, away, updatedAt: new Date().toISOString(), via };
}

function extractBoxTeams(payload: unknown): any[] {
  if (!payload) return [];
  if (Array.isArray(payload)) return payload.filter((t) => t && typeof t === "object");
  const obj = payload as any;
  if (obj.data) return extractBoxTeams(obj.data);
  if (obj.home || obj.away) return [obj.home, obj.away].filter(Boolean);
  return [];
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS_HEADERS });
  if (req.method !== "GET") return json({ error: "Method not allowed", code: "BAD_REQUEST" }, 405);

  const url = new URL(req.url);
  const route = (url.searchParams.get("route") ?? url.pathname.replace(/^\/sports-stats\/?/, "")).replace(/\/+$/, "");
  const matchId = (url.searchParams.get("matchId") || url.searchParams.get("id") || "").trim();
  if (!/^\d+$/.test(matchId)) return json({ error: "matchId must be numeric", code: "BAD_REQUEST" }, 400);

  const names = {
    home: url.searchParams.get("homeName")?.trim() || undefined,
    away: url.searchParams.get("awayName")?.trim() || undefined,
  };

  try {
    if (route === "box-score") {
      const res = await callUpstream<unknown>(`/football/box-score/${matchId}`);
      if (res.ok && res.data) {
        const payload = buildBoxScore(matchId, res.data, "relay", names);
        if (payload) return json(payload);
      }
      return json({
        ...(res.error ? failure(res.status, res.error) : {}),
        error: res.error || `Player box score for ${matchId} is not available yet`,
        code: "BOX_SCORE_UNAVAILABLE",
      }, 502);
    }

    // Default route: team statistics.
    const res = await callUpstream<unknown>(`/football/statistics/${matchId}`);
    if (res.ok && res.data) {
      const payload = buildStatistics(matchId, res.data, "relay", names);
      if (payload?.rows.length) return json(payload);
    }
    return json({
      ...(res.error ? failure(res.status, res.error) : {}),
      error: res.error || `Match statistics for ${matchId} are not available yet`,
      code: "STATISTICS_UNAVAILABLE",
    }, 502);
  } catch (err) {
    console.error("sports-stats error", err);
    return json({ error: (err as Error)?.message || "Relay failed", code: "RELAY_ERROR" }, 500);
  }
});
