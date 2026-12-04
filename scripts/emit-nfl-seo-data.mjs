/**
 * Snapshot the NFL league catalogue into dist/spa/.nfl-leagues.json.
 *
 * `shared/nfl-leagues.ts` is the single source of truth, but it is TypeScript
 * and the CI image should not need a TS loader just to read a constant. This
 * emits a plain JSON copy right after the Vite build, and scripts/seo-nfl.mjs
 * consumes it.
 *
 * It parses the exported array literally rather than importing it, so this
 * stays dependency-free; a shape check below fails the build loudly if the
 * source file is ever restructured in a way this cannot follow.
 */
import { readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';

const SRC = 'shared/nfl-leagues.ts';
const OUT = 'dist/spa/.nfl-leagues.json';

async function main() {
  const src = await readFile(SRC, 'utf8');

  // Pull the array literal out of `export const NFL_LEAGUES: NflLeague[] = [ … ];`
  // Note the type annotation contains its own brackets, so anchor on the `=`
  // that follows the type and take the first `[` after it.
  const start = src.indexOf('export const NFL_LEAGUES');
  if (start < 0) throw new Error('NFL_LEAGUES export not found');
  const assign = src.indexOf('=', start);
  if (assign < 0) throw new Error('NFL_LEAGUES assignment not found');
  const bracket = src.indexOf('[', assign);
  if (bracket < 0) throw new Error('NFL_LEAGUES array not found');

  // Walk to the matching close bracket, respecting strings and comments.
  let depth = 0;
  let i = bracket;
  let inString = null;
  let inLineComment = false;
  let inBlockComment = false;
  for (; i < src.length; i += 1) {
    const c = src[i];
    const next = src[i + 1];
    if (inLineComment) {
      if (c === '\n') inLineComment = false;
      continue;
    }
    if (inBlockComment) {
      if (c === '*' && next === '/') { inBlockComment = false; i += 1; }
      continue;
    }
    if (inString) {
      if (c === '\\') { i += 1; continue; }
      if (c === inString) inString = null;
      continue;
    }
    if (c === '/' && next === '/') { inLineComment = true; i += 1; continue; }
    if (c === '/' && next === '*') { inBlockComment = true; i += 1; continue; }
    if (c === '"' || c === "'" || c === '`') { inString = c; continue; }
    if (c === '[') depth += 1;
    if (c === ']') {
      depth -= 1;
      if (depth === 0) break;
    }
  }
  const literal = src.slice(bracket, i + 1);

  // The array is plain object/array literals, so JSON.parse works once the few
  // JS-isms are normalised. Order matters: comments first (a `//` must never be
  // mistaken for a value), then unquoted keys, then trailing commas. Strings
  // are already double-quoted in the source, so JSON can carry them as-is.
  let jsonish = literal
    .replace(/\/\*[\s\S]*?\*\//g, '')        // block comments
    .replace(/(^|[^:"'])\/\/[^\n]*/g, '$1')   // line comments, but not inside "https://"
    .replace(/([{,]\s*)([A-Za-z_$][\w$]*)(\s*:)/g, '$1"$2"$3')  // unquoted keys
    .replace(/,\s*([\]}])/g, '$1');             // trailing commas

  let leagues;
  try {
    leagues = JSON.parse(jsonish);
  } catch (err) {
    throw new Error(`could not parse NFL_LEAGUES literal: ${err.message}`);
  }

  if (!Array.isArray(leagues) || leagues.length === 0) {
    throw new Error('NFL_LEAGUES parsed to an empty list');
  }
  for (const l of leagues) {
    for (const field of ['id', 'name', 'short', 'leagueType', 'upstream', 'phase']) {
      if (!l[field]) throw new Error(`league ${l.id ?? '(no id)'} is missing "${field}"`);
    }
  }

  // Keyword union, mirroring nflKeywords() in the shared module.
  const base = [
    'NFL scores', 'NFL live scores', 'NFL standings', 'NFL schedule', 'NFL results',
    'American football scores', 'football scores today',
    'NCAA football scores', 'college football scores', 'college football standings',
  ];
  const keywords = [];
  const seen = new Set();
  const add = (k) => {
    const t = String(k).trim();
    const key = t.toLowerCase();
    if (!t || seen.has(key)) return;
    seen.add(key);
    keywords.push(t);
  };
  base.forEach(add);
  for (const l of leagues) {
    add(l.name);
    add(`${l.short} scores`);
    for (const k of l.keywords ?? []) add(k);
  }

  if (!existsSync('dist/spa')) throw new Error('dist/spa missing — run the Vite build first');
  await writeFile(OUT, JSON.stringify({ leagues, keywords }, null, 2), 'utf8');
  console.log(`[nfl-seo-data] ${leagues.length} competitions, ${keywords.length} keywords -> ${OUT}`);
}

main().catch((err) => {
  console.error('[nfl-seo-data] failed:', err.message);
  process.exit(1);
});
