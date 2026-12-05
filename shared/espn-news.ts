/**
 * Sports news, sourced from ESPN's public site API.
 *
 * ESPN exposes a per-league news feed at
 *   https://site.api.espn.com/apis/site/v2/sports/<sport>/<league>/news
 * which returns a `header` plus an `articles` array. The payload is large and
 * loosely typed — one story can carry a dozen images of four different kinds —
 * so everything the UI needs is normalised here, once, in `shared/` where the
 * app, the dev server and the Edge Function can all use the same mapping.
 *
 * Kept deliberately free of any dependency: it is bundled for the browser, for
 * Node and for Deno.
 */

/** The feeds this site surfaces, in the order they appear in the tab strip. */
export interface EspnFeed {
  /** Stable id used in URLs and React keys. */
  id: string;
  /** Label shown on the category chip. */
  label: string;
  /** ESPN's sport segment in the path. */
  sport: string;
  /** ESPN's league segment in the path. */
  league: string;
}

/**
 * A league ESPN actually publishes a feed for. Chosen to line up with the
 * competitions this site already covers, so a reader can move between a
 * scoreboard and its news without leaving the subject.
 */
export const ESPN_FEEDS: EspnFeed[] = [
  { id: 'premier-league', label: 'Premier League', sport: 'soccer', league: 'eng.1' },
  { id: 'champions-league', label: 'Champions League', sport: 'soccer', league: 'uefa.champions' },
  { id: 'la-liga', label: 'La Liga', sport: 'soccer', league: 'esp.1' },
  { id: 'serie-a', label: 'Serie A', sport: 'soccer', league: 'ita.1' },
  { id: 'bundesliga', label: 'Bundesliga', sport: 'soccer', league: 'ger.1' },
  { id: 'ligue-1', label: 'Ligue 1', sport: 'soccer', league: 'fra.1' },
  { id: 'nba', label: 'NBA', sport: 'basketball', league: 'nba' },
  { id: 'nfl', label: 'NFL', sport: 'football', league: 'nfl' },
];

/** The feed the section opens on. */
export const DEFAULT_ESPN_FEED = ESPN_FEEDS[0];

export function findEspnFeed(id?: string | null): EspnFeed | null {
  if (!id) return null;
  const key = id.trim().toLowerCase();
  return ESPN_FEEDS.find((f) => f.id === key || f.league.toLowerCase() === key) ?? null;
}

/** Path segment for ESPN, e.g. `sports/soccer/eng.1/news`. */
export function espnFeedPath(feed: EspnFeed): string {
  return `${feed.sport}/${feed.league}/news`;
}

/** A story as the UI consumes it. */
export interface NewsArticle {
  id: string;
  headline: string;
  description: string;
  /** ISO timestamp of publication. */
  published: string;
  /** Relative label like "3h ago", computed at render time. */
  /** Article image, already upgraded to a usable size. */
  image?: string;
  /** Image credit, shown under the picture when ESPN supplies it. */
  imageCredit?: string;
  /** Byline(s), e.g. "Rob Dawson and Mark Ogden". */
  byline?: string;
  /** Canonical ESPN story URL. */
  url?: string;
  /** Which feed answered, for the tab strip and the source line. */
  feedId: string;
  feedLabel: string;
  /** ESPN's own story type: Story, HeadlineNews, Preview, Recap… */
  type?: string;
}

export interface NewsFeedResponse {
  feed: EspnFeed;
  articles: NewsArticle[];
  /** The feed-level heading ESPN returns, e.g. "Premier League News". */
  header?: string;
  updatedAt: string;
  /** Where the payload came from, mirroring the rest of the app's convention. */
  via?: string;
}

/* ----------------------------- normalisation ----------------------------- */

type Dict = Record<string, unknown>;

const asDict = (v: unknown): Dict | null => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Dict) : null);
const asArray = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const str = (v: unknown): string | undefined =>
  typeof v === 'string' && v.trim() ? v.trim() : undefined;

/**
 * Pick the best image for a card.
 *
 * ESPN labels images inconsistently between sports: soccer stories carry a
 * `header` still, while basketball and football stories often ship only
 * `stitcher` graphics, and some carry both. Prefer a photographic header at a
 * generous size, fall back to any 16:9 art, then to whatever exists. Media
 * entries are video thumbnails and are skipped unless nothing else is left.
 */
export function pickArticleImage(images: unknown): { url?: string; credit?: string } {
  const list = asArray(images)
    .map(asDict)
    .filter((i): i is Dict => Boolean(i) && Boolean(str(i.url)));

  if (list.length === 0) return {};

  const score = (img: Dict): number => {
    const type = (str(img.type) ?? '').toLowerCase();
    const ratio = (str(img.ratio) ?? '').toLowerCase();
    const width = typeof img.width === 'number' ? img.width : 0;
    let n = 0;
    if (type === 'header') n += 100;         // a real photo beats a graphic
    if (type === 'stitcher') n += 20;
    if (type === 'media') n -= 50;           // video thumbnail, last resort
    if (ratio === '16x9') n += 30;
    if (width >= 1200) n += 15;              // card is rendered wide
    else if (width >= 600) n += 8;
    return n;
  };

  const best = [...list].sort((a, b) => score(b) - score(a))[0];
  return { url: str(best.url), credit: str(best.credit) };
}

/** The first league-ish category description, used as a fallback label. */
function categoryLabel(categories: unknown): string | undefined {
  for (const raw of asArray(categories)) {
    const c = asDict(raw);
    if (!c) continue;
    if (str(c.type) === 'league') {
      const league = asDict(c.league);
      const label = str(league?.abbreviation) ?? str(league?.description) ?? str(c.description);
      if (label) return label;
    }
  }
  return undefined;
}

/** Normalise one ESPN article. Returns null for anything without a headline. */
export function mapEspnArticle(raw: unknown, feed: EspnFeed): NewsArticle | null {
  const row = asDict(raw);
  if (!row) return null;

  const headline = str(row.headline) ?? str(row.title);
  if (!headline) return null;

  const images = pickArticleImage(row.images);
  const links = asDict(row.links);
  const web = asDict(links?.web);

  return {
    id: String(row.id ?? row.nowId ?? headline).slice(0, 80),
    headline,
    description: str(row.description) ?? '',
    published: str(row.published) ?? str(row.lastModified) ?? '',
    ...(images.url ? { image: images.url } : {}),
    ...(images.credit ? { imageCredit: images.credit } : {}),
    ...(str(row.byline) ? { byline: str(row.byline) } : {}),
    ...(str(web?.href) ? { url: str(web?.href) } : {}),
    feedId: feed.id,
    feedLabel: feed.label,
    ...(str(row.type) ? { type: str(row.type) } : {}),
  };
}

/**
 * Normalise a whole ESPN news payload.
 *
 * The endpoint is inconsistent about the envelope: sometimes `articles`, and
 * the sports-specific variants occasionally nest under `data`. Accept all of
 * them rather than failing a whole section over a shape difference.
 */
export function mapEspnNews(payload: unknown, feed: EspnFeed): NewsFeedResponse {
  const root = asDict(payload);
  const candidates = [
    ...asArray(root?.articles),
    ...asArray(asDict(root?.data)?.articles),
  ];

  const seen = new Set<string>();
  const articles: NewsArticle[] = [];
  for (const raw of candidates) {
    const article = mapEspnArticle(raw, feed);
    if (!article) continue;
    if (seen.has(article.id)) continue;
    seen.add(article.id);
    articles.push(article);
  }

  // Newest first; ESPN usually already sorts this way but not always when a
  // feed mixes Story and Preview entries.
  articles.sort((a, b) => Date.parse(b.published || '0') - Date.parse(a.published || '0'));

  return {
    feed,
    articles,
    ...(str(root?.header) ? { header: str(root?.header) } : {}),
    updatedAt: new Date().toISOString(),
    via: 'espn',
  };
}

/* -------------------------------- helpers -------------------------------- */

/**
 * Merge several feeds into one list, interleaved so the top of the page is not
 * six Premier League stories in a row. Each feed keeps its own relative order.
 */
export function interleaveFeeds(responses: NewsFeedResponse[], limit = 24): NewsArticle[] {
  const queues = responses.map((r) => [...r.articles]);
  const out: NewsArticle[] = [];
  const seen = new Set<string>();
  let progressed = true;

  while (out.length < limit && progressed) {
    progressed = false;
    for (const queue of queues) {
      const next = queue.shift();
      if (!next) continue;
      progressed = true;
      if (seen.has(next.id)) continue;
      seen.add(next.id);
      out.push(next);
      if (out.length >= limit) break;
    }
  }
  return out;
}

/** "3h ago" style label. Kept out of the component so it can be tested. */
export function relativeTime(iso: string, now = Date.now()): string {
  const then = Date.parse(iso);
  if (!Number.isFinite(then)) return '';
  const minutes = Math.round((now - then) / 60_000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(then).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}
