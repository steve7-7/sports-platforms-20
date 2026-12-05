// Supabase Edge Function: ESPN sports news relay.
//
// Why this exists: ESPN's site API sends no CORS headers, so a browser on
// todayscores.hyper.co.ke cannot read it directly. This function makes the
// hop, trims the payload to what the cards render, and returns it with the
// CORS headers the app needs.
//
// Routes (all GET):
//   ?feed=premier-league&limit=24     one league's news
//
// `feed` is one of the ids in shared/espn-news.ts. Deliberately not a raw
// ESPN path: an open proxy is a liability, and it would let a caller hit
// arbitrary endpoints on our behalf.
//
// Deploy: `supabase functions deploy sports-news --no-verify-jwt`
// Secrets: none required — ESPN's site API is public. Optional ALLOWED_ORIGIN.
//
// The mapping below mirrors shared/espn-news.ts. Supabase bundles from the
// functions folder and cannot import shared/, so the logic is duplicated here
// deliberately; tests assert the two stay in agreement.

const ESPN_BASE = "https://site.api.espn.com/apis/site/v2/sports";

interface EspnFeed {
  id: string;
  label: string;
  sport: string;
  league: string;
}

const FEEDS: EspnFeed[] = [
  { id: "premier-league", label: "Premier League", sport: "soccer", league: "eng.1" },
  { id: "champions-league", label: "Champions League", sport: "soccer", league: "uefa.champions" },
  { id: "la-liga", label: "La Liga", sport: "soccer", league: "esp.1" },
  { id: "serie-a", label: "Serie A", sport: "soccer", league: "ita.1" },
  { id: "bundesliga", label: "Bundesliga", sport: "soccer", league: "ger.1" },
  { id: "ligue-1", label: "Ligue 1", sport: "soccer", league: "fra.1" },
  { id: "nba", label: "NBA", sport: "basketball", league: "nba" },
  { id: "nfl", label: "NFL", sport: "football", league: "nfl" },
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
      // Editors publish a few stories an hour; five minutes is fresh enough
      // and keeps this polite to a public endpoint.
      "cache-control": "public, max-age=120, s-maxage=300",
    },
  });
}

type Dict = Record<string, unknown>;
const asDict = (v: unknown): Dict | null =>
  v && typeof v === "object" && !Array.isArray(v) ? (v as Dict) : null;
const asArray = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const str = (v: unknown): string | undefined =>
  typeof v === "string" && v.trim() ? v.trim() : undefined;

function pickImage(images: unknown): { url?: string; credit?: string } {
  const list = asArray(images)
    .map(asDict)
    .filter((i): i is Dict => Boolean(i) && Boolean(str(i.url)));
  if (list.length === 0) return {};

  const score = (img: Dict): number => {
    const type = (str(img.type) ?? "").toLowerCase();
    const ratio = (str(img.ratio) ?? "").toLowerCase();
    const width = typeof img.width === "number" ? img.width : 0;
    let n = 0;
    if (type === "header") n += 100;
    if (type === "stitcher") n += 20;
    if (type === "media") n -= 50;
    if (ratio === "16x9") n += 30;
    if (width >= 1200) n += 15;
    else if (width >= 600) n += 8;
    return n;
  };

  const best = [...list].sort((a, b) => score(b) - score(a))[0];
  return { url: str(best.url), credit: str(best.credit) };
}

function mapArticle(raw: unknown, feed: EspnFeed) {
  const row = asDict(raw);
  if (!row) return null;
  const headline = str(row.headline) ?? str(row.title);
  if (!headline) return null;

  const image = pickImage(row.images);
  const links = asDict(row.links);
  const web = asDict(links?.web);

  return {
    id: String(row.id ?? row.nowId ?? headline).slice(0, 80),
    headline,
    description: str(row.description) ?? "",
    published: str(row.published) ?? str(row.lastModified) ?? "",
    ...(image.url ? { image: image.url } : {}),
    ...(image.credit ? { imageCredit: image.credit } : {}),
    ...(str(row.byline) ? { byline: str(row.byline) } : {}),
    ...(str(web?.href) ? { url: str(web?.href) } : {}),
    feedId: feed.id,
    feedLabel: feed.label,
    ...(str(row.type) ? { type: str(row.type) } : {}),
  };
}

function mapNews(payload: unknown, feed: EspnFeed) {
  const root = asDict(payload);
  const candidates = [
    ...asArray(root?.articles),
    ...asArray(asDict(root?.data)?.articles),
  ];

  const seen = new Set<string>();
  const articles: ReturnType<typeof mapArticle>[] = [];
  for (const raw of candidates) {
    const article = mapArticle(raw, feed);
    if (!article || seen.has(article.id)) continue;
    seen.add(article.id);
    articles.push(article);
  }

  articles.sort((a, b) => Date.parse(b!.published || "0") - Date.parse(a!.published || "0"));

  return {
    feed,
    articles,
    ...(str(root?.header) ? { header: str(root?.header) } : {}),
    updatedAt: new Date().toISOString(),
    via: "espn",
  };
}

async function serve(req: Request): Promise<Response> {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS_HEADERS });
  if (req.method !== "GET") return json({ error: "Method not allowed", code: "BAD_REQUEST" }, 405);

  const url = new URL(req.url);
  const key = (url.searchParams.get("feed") ?? "").trim().toLowerCase();
  const feed = FEEDS.find((f) => f.id === key) ?? FEEDS[0];
  const limit = Math.min(Math.max(Number.parseInt(url.searchParams.get("limit") ?? "24", 10) || 24, 1), 40);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10_000);
  try {
    const res = await fetch(`${ESPN_BASE}/${feed.sport}/${feed.league}/news`, {
      headers: {
        accept: "application/json",
        "user-agent": "todayscores/1.0 (+https://todayscores.hyper.co.ke)",
      },
      signal: controller.signal,
    });
    if (!res.ok) {
      const detail = (await res.text()).slice(0, 200);
      return json(
        {
          error: "ESPN returned an error",
          detail: `HTTP ${res.status}: ${detail}`,
          code: "UPSTREAM_ERROR",
          upstreamStatus: res.status,
        },
        502,
      );
    }
    const payload = mapNews(await res.json(), feed);
    payload.articles = payload.articles.slice(0, limit);
    return json(payload);
  } catch (err) {
    const aborted = (err as Error)?.name === "AbortError";
    return json(
      {
        error: aborted ? "ESPN took too long to respond" : "ESPN could not be reached",
        detail: (err as Error)?.message,
        code: "UPSTREAM_UNREACHABLE",
      },
      502,
    );
  } finally {
    clearTimeout(timer);
  }
}

Deno.serve(serve);
