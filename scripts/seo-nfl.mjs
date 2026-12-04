/**
 * Give /nfl its own crawlable document.
 *
 * The site is a static SPA: every route serves the same index.html, so without
 * this the NFL page would share the home page's title, description and
 * keywords. Search engines that do not execute JavaScript (and the ones that
 * do, but weigh the served HTML most) would never see anything NFL-specific.
 *
 * This writes dist/spa/nfl/index.html — a copy of the built shell with the
 * head rewritten for the NFL page. GitHub Pages serves it for /nfl before
 * falling back to 404.html, so:
 *
 *   /nfl        -> this document (real <title>, description, keywords, h1…)
 *   /nfl?date=… -> this document; the router reads the query string
 *
 * Anything else still resolves through the SPA fallback.
 *
 * Run automatically by `npm run build:client`.
 */
import { readFile, writeFile, mkdir, rm } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const SITE = 'https://todayscores.hyper.co.ke';
const OUT_DIR = 'dist/spa';

const escape = (s) =>
  String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const strip = (s) => String(s).replace(/\s+/g, ' ').trim();

/** Replace the content of a meta tag, inserting one if it is missing. */
function setMeta(html, { name, property }, content) {
  const attr = name ? `name="${name}"` : `property="${property}"`;
  const re = new RegExp(`<meta\\s+${attr}\\s+content="[^"]*"\\s*/?>`, 'i');
  const tag = `<meta ${attr} content="${escape(content)}" />`;
  if (re.test(html)) return html.replace(re, tag);
  return html.replace('</head>', `  ${tag}\n  </head>`);
}

function setTitle(html, title) {
  const safe = escape(title);
  let out = html.replace(/<title>[^<]*<\/title>/i, `<title>${safe}</title>`);
  out = out.replace(/(<meta\s+name="title"\s+content=")[^"]*(")/i, `$1${safe}$2`);
  return out;
}

function setCanonical(html, url) {
  let out = html.replace(
    /<link\s+rel="canonical"\s+href="[^"]*"\s*\/?>/i,
    `<link rel="canonical" href="${escape(url)}" />`,
  );
  out = out.replace(
    /<link\s+rel="alternate"\s+hreflang="en"\s+href="[^"]*"\s*\/?>/i,
    `<link rel="alternate" hreflang="en" href="${escape(url)}" />`,
  );
  return out;
}

/** Replace the WebSite JSON-LD block with NFL-specific structured data. */
function setJsonLd(html, blocks) {
  const scripts = [...html.matchAll(/<script type="application\/ld\+json">[\s\S]*?<\/script>/gi)];
  if (scripts.length === 0) return html;
  const payload = blocks.map((b) => `  <script type="application/ld+json">\n${JSON.stringify(b, null, 2)}\n  </script>`).join('\n');
  // Replace the first block (the WebSite one) and drop any others, so the page
  // does not claim to be several things at once.
  const first = scripts[0][0];
  let out = html.replace(first, payload);
  for (const m of scripts.slice(1)) out = out.replace(m[0], '');
  return out;
}

/**
 * Inject a crawler-visible header and competition list straight after <body>.
 *
 * It is styled to match the app and is replaced the moment React hydrates, so
 * it is not a bait-and-switch: the same words the page ranks for are the words
 * a visitor sees, in the same place.
 */
function injectNoscriptContent(html, { title, description, leagues }) {
  const items = leagues
    .map((l) => `<li><strong>${escape(l.name)}</strong>${l.short && l.short !== l.name ? ` (${escape(l.short)})` : ''} — live scores, fixtures and standings</li>`)
    .join('\n          ');
  const block = `  <div id="ssr-nfl" style="max-width:64rem;margin:0 auto;padding:2rem 1rem;color:#e5e7eb;background:#0a1128;font-family:system-ui,sans-serif">
      <h1 style="font-size:2rem;font-weight:900;margin:0 0 .5rem">${escape(title)}</h1>
      <p style="color:#9ca3af;margin:0 0 1rem">${escape(description)}</p>
      <h2 style="font-size:1rem;font-weight:700;margin:1.25rem 0 .5rem">Competitions covered</h2>
      <ul style="line-height:1.7;color:#cbd5e1">
          ${items}
      </ul>
      <p style="margin-top:1.25rem"><a href="${SITE}/nfl" style="color:#00ff88">Open the live NFL scoreboard →</a></p>
  </div>
`;
  return html.replace(/<body([^>]*)>/i, `<body$1>\n${block}`);
}

async function main() {
  const shellPath = path.join(OUT_DIR, 'index.html');
  if (!existsSync(shellPath)) {
    console.error(`[seo-nfl] ${shellPath} not found — run the Vite build first`);
    process.exit(1);
  }

  // Import the league catalogue from the compiled shared module. tsx/esbuild is
  // not guaranteed in CI, so read the constants through a tiny esbuild-free
  // path: the module is plain TS with only type annotations, which Node cannot
  // strip on its own in older versions — so fall back to a JSON snapshot that
  // the build step writes alongside this script.
  const dataPath = path.join(OUT_DIR, '.nfl-leagues.json');
  let leagues;
  let keywords;
  if (existsSync(dataPath)) {
    const data = JSON.parse(await readFile(dataPath, 'utf8'));
    leagues = data.leagues;
    keywords = data.keywords;
  } else {
    console.error(`[seo-nfl] ${dataPath} not found — run scripts/emit-nfl-seo-data.mjs first`);
    process.exit(1);
  }

  const title = 'NFL Scores, Live Results & Standings — Every Game, Every Week';
  const description =
    'Live NFL and college football scores, quarter-by-quarter results, conference and division standings. ' +
    'Follow the NFL regular season, playoffs and Super Bowl, plus the SEC, Big Ten, Big 12, ACC, Pac-12 and every FBS conference.';
  const keywordList = keywords.join(', ');
  const url = `${SITE}/nfl`;

  let html = await readFile(shellPath, 'utf8');

  html = setTitle(html, title);
  html = setMeta(html, { name: 'title' }, title);
  html = setMeta(html, { name: 'description' }, description);
  html = setMeta(html, { name: 'keywords' }, keywordList);
  html = setCanonical(html, url);
  html = setMeta(html, { property: 'og:url' }, url);
  html = setMeta(html, { property: 'og:title' }, title);
  html = setMeta(html, { property: 'og:description' }, description);
  html = setMeta(html, { property: 'twitter:url' }, url);
  html = setMeta(html, { property: 'twitter:title' }, title);
  html = setMeta(html, { property: 'twitter:description' }, description);

  // Structured data: the page itself, the competition list, and a breadcrumb.
  const itemList = {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name: 'NFL and college football competitions covered',
    numberOfItems: leagues.length,
    itemListElement: leagues.map((l, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: l.name,
      ...(l.leagueType === 'NCAA' ? { description: 'NCAA FBS college football' } : {}),
    })),
  };
  const sportsEventSeries = {
    '@context': 'https://schema.org',
    '@type': 'SportsOrganization',
    name: 'National Football League',
    alternateName: 'NFL',
    sport: 'American Football',
    url: 'https://www.nfl.com/',
  };
  html = setJsonLd(html, [
    {
      '@context': 'https://schema.org',
      '@type': 'WebPage',
      name: title,
      description,
      url,
      inLanguage: 'en',
      isPartOf: { '@type': 'WebSite', name: 'ScoreHub', url: `${SITE}/` },
      about: [
        { '@type': 'Thing', name: 'NFL' },
        { '@type': 'Thing', name: 'College football' },
      ],
      keywords: keywords.join(', '),
    },
    itemList,
    sportsEventSeries,
    {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Home', item: `${SITE}/` },
        { '@type': 'ListItem', position: 2, name: 'NFL', item: url },
      ],
    },
  ]);

  html = injectNoscriptContent(html, { title, description: strip(description), leagues });

  await mkdir(path.join(OUT_DIR, 'nfl'), { recursive: true });
  await writeFile(path.join(OUT_DIR, 'nfl', 'index.html'), html, 'utf8');

  // The catalogue snapshot is a build input, not a published asset.
  await rm(path.join(OUT_DIR, '.nfl-leagues.json'), { force: true });

  // ---- sitemap + robots ------------------------------------------------
  // Without these the new document is only findable by someone who already
  // knows the URL. The home page and /nfl are the two crawlable entry points;
  // deeper routes are client-rendered from query state and are not listed.
  const routes = [
    { loc: `${SITE}/`, changefreq: 'hourly', priority: '1.0' },
    { loc: `${SITE}/nfl`, changefreq: 'hourly', priority: '0.9' },
  ];
  const sitemap =
    '<?xml version="1.0" encoding="UTF-8"?>\n' +
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
    routes
      .map(
        (r) =>
          `  <url>\n    <loc>${r.loc}</loc>\n` +
          `    <lastmod>${new Date().toISOString().slice(0, 10)}</lastmod>\n` +
          `    <changefreq>${r.changefreq}</changefreq>\n` +
          `    <priority>${r.priority}</priority>\n  </url>`,
      )
      .join('\n') +
    '\n</urlset>\n';

  const robots = [
    'User-agent: Googlebot',
    'Allow: /',
    '',
    'User-agent: Bingbot',
    'Allow: /',
    '',
    'User-agent: Twitterbot',
    'Allow: /',
    '',
    'User-agent: facebookexternalhit',
    'Allow: /',
    '',
    'User-agent: *',
    'Allow: /',
    '',
    `Sitemap: ${SITE}/sitemap.xml`,
    '',
  ].join('\n');

  await writeFile(path.join(OUT_DIR, 'sitemap.xml'), sitemap, 'utf8');
  await writeFile(path.join(OUT_DIR, 'robots.txt'), robots, 'utf8');

  console.log(`[seo-nfl] wrote ${OUT_DIR}/nfl/index.html`);
  console.log(`[seo-nfl] wrote ${OUT_DIR}/sitemap.xml (${routes.length} urls) and robots.txt`);
  console.log(`[seo-nfl] ${leagues.length} competitions, ${keywords.length} keywords`);
}

main().catch((err) => {
  console.error('[seo-nfl] failed', err);
  process.exit(1);
});
