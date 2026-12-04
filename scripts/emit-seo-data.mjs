/**
 * Snapshot the curated competition catalogues into dist/spa/.seo-data.json.
 *
 * `shared/nfl-leagues.ts` and `shared/basketball-leagues.ts` are the single
 * source of truth for what the pages rank for, but they are TypeScript and CI
 * should not need a TS loader just to read constants. This parses the exported
 * array literals and writes one JSON file for the SEO document builders.
 *
 * Dependency-free on purpose. A shape check below fails the build loudly if
 * either source file is restructured in a way this cannot follow, rather than
 * silently shipping a page with no keywords.
 */
import { readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';

const OUT = 'dist/spa/.seo-data.json';

/** Extract the array literal assigned to `export const <name>`. */
function extractArray(src, name) {
  const start = src.indexOf(`export const ${name}`);
  if (start < 0) throw new Error(`${name} export not found`);
  // The type annotation contains its own brackets, so anchor on the `=`.
  const assign = src.indexOf('=', start);
  if (assign < 0) throw new Error(`${name} assignment not found`);
  const bracket = src.indexOf('[', assign);
  if (bracket < 0) throw new Error(`${name} array not found`);

  let depth = 0;
  let i = bracket;
  let inString = null;
  let inLineComment = false;
  let inBlockComment = false;
  for (; i < src.length; i += 1) {
    const c = src[i];
    const next = src[i + 1];
    if (inLineComment) { if (c === '\n') inLineComment = false; continue; }
    if (inBlockComment) { if (c === '*' && next === '/') { inBlockComment = false; i += 1; } continue; }
    if (inString) {
      if (c === '\\') { i += 1; continue; }
      if (c === inString) inString = null;
      continue;
    }
    if (c === '/' && next === '/') { inLineComment = true; i += 1; continue; }
    if (c === '/' && next === '*') { inBlockComment = true; i += 1; continue; }
    if (c === '"' || c === "'" || c === '`') { inString = c; continue; }
    if (c === '[') depth += 1;
    if (c === ']') { depth -= 1; if (depth === 0) break; }
  }
  return src.slice(bracket, i + 1);
}

/**
 * Turn a JS object-literal array into JSON.
 *
 * Order matters: comments first (a `//` must never be read as a value), then
 * unquoted keys, then trailing commas. Strings in these files are already
 * double-quoted, so JSON can carry them through untouched.
 */
function toJson(literal, label) {
  const jsonish = literal
    .replace(/\/\*[\s\S]*?\*\//g, '')          // block comments
    .replace(/(^|[^:"'])\/\/[^\n]*/g, '$1')    // line comments, but not "https://"
    .replace(/([{,]\s*)([A-Za-z_$][\w$]*)(\s*:)/g, '$1"$2"$3')  // unquoted keys
    .replace(/,\s*([\]}])/g, '$1');            // trailing commas
  try {
    return JSON.parse(jsonish);
  } catch (err) {
    throw new Error(`could not parse ${label}: ${err.message}`);
  }
}

function requireFields(rows, label, fields) {
  if (!Array.isArray(rows) || rows.length === 0) throw new Error(`${label} parsed to an empty list`);
  for (const r of rows) {
    for (const f of fields) {
      if (!r[f]) throw new Error(`${label} entry ${r.id ?? '(no id)'} is missing "${f}"`);
    }
  }
}

/** De-duplicate while keeping first-seen order. */
function uniq(list) {
  const seen = new Set();
  const out = [];
  for (const k of list) {
    const t = String(k).trim();
    const key = t.toLowerCase();
    if (!t || seen.has(key)) continue;
    seen.add(key);
    out.push(t);
  }
  return out;
}

async function main() {
  const nflSrc = await readFile('shared/nfl-leagues.ts', 'utf8');
  const bbSrc = await readFile('shared/basketball-leagues.ts', 'utf8');

  const nflLegagues = toJson(extractArray(nflSrc, 'NFL_LEAGUES'), 'NFL_LEAGUES');
  requireFields(nflLegagues, 'NFL_LEAGUES', ['id', 'name', 'short', 'leagueType', 'upstream', 'phase']);

  const bbLeagues = toJson(extractArray(bbSrc, 'BASKETBALL_LEAGUES'), 'BASKETBALL_LEAGUES');
  requireFields(bbLeagues, 'BASKETBALL_LEAGUES', ['id', 'name', 'short', 'country', 'region']);

  // Keyword unions, mirroring nflKeywords() / basketballKeywords().
  const nflKeywords = uniq([
    'NFL scores', 'NFL live scores', 'NFL standings', 'NFL schedule', 'NFL results',
    'American football scores', 'football scores today',
    'NCAA football scores', 'college football scores', 'college football standings',
    ...nflLegagues.flatMap((l) => [l.name, `${l.short} scores`, ...(l.keywords ?? [])]),
  ]);

  const bbKeywords = uniq([
    'basketball scores', 'basketball live scores', 'basketball standings',
    'basketball schedule', 'basketball results',
    'NBA scores', 'NBA live scores', 'NBA standings', 'NBA scores today',
    'EuroLeague scores', 'EuroLeague standings',
    'college basketball scores', 'live basketball scoreboard', 'basketball scores today',
    ...bbLeagues.flatMap((l) => [
      l.name,
      // CBA and NBL mean more than one competition, so their generic
      // "<short> scores" terms would be ambiguous; the entries opt out.
      ...(l.ambiguousShort ? [] : [`${l.short} scores`, `${l.short} standings`]),
      ...(l.keywords ?? []),
    ]),
  ]);

  const payload = {
    nfl: { leagues: nflLegagues, keywords: nflKeywords },
    basketball: { leagues: bbLeagues, keywords: bbKeywords },
  };

  if (!existsSync('dist/spa')) throw new Error('dist/spa missing — run the Vite build first');
  await writeFile(OUT, JSON.stringify(payload, null, 2), 'utf8');
  console.log(
    `[seo-data] nfl: ${nflLegagues.length} competitions, ${nflKeywords.length} keywords | ` +
    `basketball: ${bbLeagues.length} competitions, ${bbKeywords.length} keywords`,
  );
}

main().catch((err) => {
  console.error('[seo-data] failed:', err.message);
  process.exit(1);
});
