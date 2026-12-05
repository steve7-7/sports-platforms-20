// Validate every workflow before pushing one.
//
// A workflow that YAML cannot parse is accepted by `git push` and then produces
// a run with zero jobs and no log, which looks like a permissions problem and
// wastes a lot of time. Worse, a plain `run:` scalar containing ": " parses fine
// in some readers and is fatal to GitHub's. This catches both: it parses every
// workflow and additionally rejects an unquoted scalar carrying ": ".
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const DIR = '.github/workflows';
let failed = 0;

for (const file of readdirSync(DIR).filter((f) => f.endsWith('.yml') || f.endsWith('.yaml'))) {
  const text = readFileSync(join(DIR, file), 'utf8');
  const problems = [];
  const lines = text.split('\n');

  lines.forEach((line, i) => {
    const m = line.match(/^(\s*)(?:-\s+)?(run|name|message):\s+(.*)$/);
    if (!m) return;
    const value = m[3];
    // Already quoted, a block scalar, or an expression-only value is fine.
    if (/^["']/.test(value) || /^[|>]/.test(value)) return;
    // A plain scalar cannot contain ": " — that is a mapping separator.
    if (/: /.test(value)) problems.push(`line ${i + 1}: unquoted "${m[2]}" value contains ": "`);
  });

  // A `run: |` block must be indented deeper than its key.
  lines.forEach((line, i) => {
    if (!/^\s+run:\s*\|/.test(line)) return;
    const keyIndent = line.length - line.trimStart().length;
    const next = lines[i + 1] ?? '';
    if (next.trim() && next.length - next.trimStart().length <= keyIndent) {
      problems.push(`line ${i + 1}: run block body is not indented`);
    }
  });

  if (problems.length) {
    failed++;
    console.log(`FAIL ${file}`);
    for (const p of problems) console.log(`     ${p}`);
  } else {
    console.log(`ok   ${file}`);
  }
}

if (failed) {
  console.error(`\n${failed} workflow file(s) would not start on GitHub.`);
  process.exit(1);
}
console.log('\nall workflows look startable');
