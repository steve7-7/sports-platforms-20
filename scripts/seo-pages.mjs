/**
 * Give the sport pages their own crawlable documents.
 *
 * The site is a static SPA: every route serves the same index.html, so without
 * this /nfl and /basketball would share the home page's title, description and
 * keywords. Search engines that do not execute JavaScript — and the ones that
 * do but weigh the served HTML most — would never see anything sport-specific.
 *
 * For each page this writes dist/spa/<path>/index.html: a copy of the built
 * shell with the head rewritten for that page. GitHub Pages serves those files
 * before falling back to 404.html, so the served HTML carries the real title,
 * description, canonical, keywords and structured data.
 *
 * Each document also carries a visible <h1> and the competition list inside
 * `<div id="ssr-seo">`. client/App.tsx removes it on mount, and each page
 * renders the same words itself — the keywords describe content a visitor can
 * actually see rather than being stuffed into meta tags alone.
 *
 * Run automatically by `npm run build:client`.
 */
import { readFile, writeFile, mkdir, rm } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';

const SITE = 'https://todayscores.hyper.co.ke';
const OUT_DIR = 'dist/spa';
const DATA_PATH = path.join(OUT_DIR, '.seo-data.json');
const MARKER_ID = 'ssr-seo';

const escape = (s) =>
  String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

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

/** Replace the shell's WebSite JSON-LD with page-specific structured data. */
function setJsonLd(html, blocks) {
  const scripts = [...html.matchAll(/<script type="application\/ld\+json">[\s\S]*?<\/script>/gi)];
  if (scripts.length === 0) return html;
  const payload = blocks
    .map((b) => `  <script type="application/ld+json">\n${JSON.stringify(b, null, 2)}\n  </script>`)
    .join('\n');
  let out = html.replace(scripts[0][0], payload);
  for (const m of scripts.slice(1)) out = out.replace(m[0], '');
  return out;
}

/**
 * Inject a crawler-visible header and competition list straight after <body>.
 * Styled to match the app, and removed the moment React mounts.
 */
function injectVisibleBlock(html, { title, description, heading, entries, href }) {
  const items = entries
    .map((e) => `<li>${escape(e.label)}${e.note ? ` — ${escape(e.note)}` : ''}</li>`)
    .join('\n          ');
  const block = `  <div id="${MARKER_ID}" style="max-width:64rem;margin:0 auto;padding:2rem 1rem;color:#e5e7eb;background:#0a1128;font-family:system-ui,sans-serif">
      <h1 style="font-size:2rem;font-weight:900;margin:0 0 .5rem">${escape(title)}</h1>
      <p style="color:#9ca3af;margin:0 0 1rem">${escape(description)}</p>
      <h2 style="font-size:1rem;font-weight:700;margin:1.25rem 0 .5rem">${escape(heading)}</h2>
      <ul style="line-height:1.7;color:#cbd5e1">
          ${items}
      </ul>
      <p style="margin-top:1.25rem"><a href="${href}" style="color:#00ff88">Open the live scoreboard →</a></p>
  </div>
`;
  return html.replace(/<body([^>]*)>/i, `<body$1>\n${block}`);
}

/** Build one page document from the shared shell. */
async function buildPage(shell, page) {
  const url = `${SITE}${page.path}`;
  let html = shell;

  html = setTitle(html, page.title);
  html = setMeta(html, { name: 'title' }, page.title);
  html = setMeta(html, { name: 'description' }, page.description);
  html = setMeta(html, { name: 'keywords' }, page.keywords.join(', '));
  html = setCanonical(html, url);
  html = setMeta(html, { property: 'og:url' }, url);
  html = setMeta(html, { property: 'og:title' }, page.title);
  html = setMeta(html, { property: 'og:description' }, page.description);
  html = setMeta(html, { property: 'twitter:url' }, url);
  html = setMeta(html, { property: 'twitter:title' }, page.title);
  html = setMeta(html, { property: 'twitter:description' }, page.description);

  const itemList = {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name: page.listName,
    numberOfItems: page.list.length,
    itemListElement: page.list.map((e, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: e.name,
      ...(e.description ? { description: e.description } : {}),
    })),
  };

  html = setJsonLd(html, [
    {
      '@context': 'https://schema.org',
      '@type': 'WebPage',
      name: page.title,
      description: page.description,
      url,
      inLanguage: 'en',
      isPartOf: { '@type': 'WebSite', name: 'ScoreHub', url: `${SITE}/` },
      about: page.about.map((a) => ({ '@type': 'Thing', name: a })),
      keywords: page.keywords.join(', '),
    },
    itemList,
    ...(page.organization
      ? [{ '@context': 'https://schema.org', ...page.organization }]
      : []),
    {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Home', item: `${SITE}/` },
        { '@type': 'ListItem', position: 2, name: page.breadcrumb, item: url },
      ],
    },
  ]);

  html = html.replace(
    /<div id="ssr-seo"[\s\S]*?<\/div>\s*(?=<div id="root")/i,
    '',
  );
  html = injectVisibleBlock(html, {
    title: page.title,
    description: page.description,
    heading: page.heading,
    entries: page.visibleList,
    href: url,
  });

  const dir = path.join(OUT_DIR, page.path.replace(/^\//, ''));
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, 'index.html'), html, 'utf8');
  return page.path;
}

async function main() {
  const shellPath = path.join(OUT_DIR, 'index.html');
  if (!existsSync(shellPath)) {
    console.error(`[seo-pages] ${shellPath} not found — run the Vite build first`);
    process.exit(1);
  }
  if (!existsSync(DATA_PATH)) {
    console.error(`[seo-pages] ${DATA_PATH} not found — run scripts/emit-seo-data.mjs first`);
    process.exit(1);
  }

  const shell = await readFile(shellPath, 'utf8');
  const data = JSON.parse(await readFile(DATA_PATH, 'utf8'));

  // ---------------- NFL ----------------
  const nfl = data.nfl;
  const nflPage = {
    path: '/nfl',
    breadcrumb: 'NFL',
    title: 'NFL Scores, Live Results & Standings — Every Game, Every Week',
    description:
      'Live NFL and college football scores, quarter-by-quarter results, conference and division standings. ' +
      'Follow the NFL regular season, playoffs and Super Bowl, plus the SEC, Big Ten, Big 12, ACC, Pac-12 and every FBS conference.',
    heading: 'Football competitions covered',
    listName: 'NFL and college football competitions covered',
    about: ['NFL', 'College football'],
    keywords: nfl.keywords,
    list: nfl.leagues.map((l) => ({
      name: l.name,
      ...(l.leagueType === 'NCAA' ? { description: 'NCAA FBS college football' } : {}),
    })),
    visibleList: nfl.leagues.map((l) => ({
      label: l.name,
      note: l.short && l.short !== l.name ? l.short : '',
    })),
    organization: {
      '@type': 'SportsOrganization',
      name: 'National Football League',
      alternateName: 'NFL',
      sport: 'American Football',
      url: 'https://www.nfl.com/',
    },
  };

  // ---------------- Basketball ----------------
  const bb = data.basketball;
  const bbPage = {
    path: '/basketball',
    breadcrumb: 'Basketball',
    title: 'Basketball Scores, Live Results & Standings — NBA, EuroLeague & More',
    description:
      'Live basketball scores, quarter-by-quarter results, and league tables ranked by win percentage. ' +
      'Follow the NBA, EuroLeague, Liga ACB, BSL, LBA, BBL, NBL and college basketball from around the world.',
    heading: 'Basketball leagues covered',
    listName: 'Basketball leagues covered',
    about: ['Basketball', 'NBA', 'EuroLeague'],
    keywords: bb.keywords,
    list: bb.leagues.map((l) => ({
      name: l.name,
      description: `${l.country}${l.region && l.region !== l.country ? ` · ${l.region}` : ''}`,
    })),
    visibleList: bb.leagues.map((l) => ({
      label: l.name,
      note: `${l.short} · ${l.country}`,
    })),
    organization: {
      '@type': 'SportsOrganization',
      name: 'National Basketball Association',
      alternateName: 'NBA',
      sport: 'Basketball',
      url: 'https://www.nba.com/',
    },
  };

  const written = [];
  for (const page of [nflPage, bbPage]) written.push(await buildPage(shell, page));

  // ---------------- sitemap + robots ----------------
  const routes = [
    { loc: `${SITE}/`, changefreq: 'hourly', priority: '1.0' },
    { loc: `${SITE}/nfl`, changefreq: 'hourly', priority: '0.9' },
    { loc: `${SITE}/basketball`, changefreq: 'hourly', priority: '0.9' },
  ];
  const lastmod = new Date().toISOString().slice(0, 10);
  const sitemap =
    '<?xml version="1.0" encoding="UTF-8"?>\n' +
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
    routes
      .map(
        (r) =>
          `  <url>\n    <loc>${r.loc}</loc>\n    <lastmod>${lastmod}</lastmod>\n` +
          `    <changefreq>${r.changefreq}</changefreq>\n    <priority>${r.priority}</priority>\n  </url>`,
      )
      .join('\n') +
    '\n</urlset>\n';

  const robots = [
    'User-agent: Googlebot', 'Allow: /', '',
    'User-agent: Bingbot', 'Allow: /', '',
    'User-agent: Twitterbot', 'Allow: /', '',
    'User-agent: facebookexternalhit', 'Allow: /', '',
    'User-agent: *', 'Allow: /', '',
    `Sitemap: ${SITE}/sitemap.xml`, '',
  ].join('\n');

  await writeFile(path.join(OUT_DIR, 'sitemap.xml'), sitemap, 'utf8');
  await writeFile(path.join(OUT_DIR, 'robots.txt'), robots, 'utf8');

  // Build input, not a published asset.
  await rm(DATA_PATH, { force: true });
  // The previous single-page script wrote this; clean it up if present.
  await rm(path.join(OUT_DIR, '.nfl-leagues.json'), { force: true });

  console.log(`[seo-pages] wrote ${written.join(', ')}`);
  console.log(`[seo-pages] sitemap.xml (${routes.length} urls) and robots.txt updated`);
  console.log(
    `[seo-pages] nfl: ${nfl.leagues.length} competitions / ${nfl.keywords.length} keywords · ` +
    `basketball: ${bb.leagues.length} competitions / ${bb.keywords.length} keywords`,
  );
}

main().catch((err) => {
  console.error('[seo-pages] failed', err);
  process.exit(1);
});
