// pnpm deps:check [--online] — every dependency of every workspace package must have a row in
// docs/dependencies.md; with --online, the latest release of each must be ≤ MAX_AGE_DAYS old
// unless its row carries a documented "**exception:**". Uses `npm view` (proxy-aware).
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DOC = join(ROOT, 'docs', 'dependencies.md');
const PACKAGES = [
  'package.json',
  'packages/shared/package.json',
  'apps/mobile/package.json',
  'supabase/package.json',
];
const MAX_AGE_DAYS = 183;
const EXCEPTION_MARK = '**exception:**';
const online = process.argv.includes('--online');

const rows = new Map();
for (const line of readFileSync(DOC, 'utf8').split('\n')) {
  if (!line.startsWith('| `')) continue;
  const name = line.split('|')[1].trim().replace(/^`|`$/g, '');
  rows.set(name, line.includes(EXCEPTION_MARK));
}

const declared = new Set();
for (const file of PACKAGES) {
  const pkg = JSON.parse(readFileSync(join(ROOT, file), 'utf8'));
  for (const section of ['dependencies', 'devDependencies']) {
    for (const [name, range] of Object.entries(pkg[section] ?? {})) {
      if (!range.startsWith('workspace:')) declared.add(name);
    }
  }
}

const problems = [];
for (const name of declared)
  if (!rows.has(name)) problems.push(`${name}: no row in docs/dependencies.md`);

const latestRelease = (name) => {
  const meta = JSON.parse(
    execFileSync('npm', ['view', name, 'time', 'dist-tags', '--json'], { encoding: 'utf8' }),
  );
  const latest = meta['dist-tags']?.latest;
  return { latest, published: meta.time?.[latest] };
};

if (online) {
  const now = Date.now();
  for (const name of declared) {
    if (rows.get(name)) continue; // documented exception, re-checked by hand each quarter
    const { latest, published } = latestRelease(name);
    if (!published) {
      problems.push(`${name}: no publish date for ${latest}`);
      continue;
    }
    const ageDays = Math.floor((now - Date.parse(published)) / 86_400_000);
    if (ageDays > MAX_AGE_DAYS)
      problems.push(`${name}: latest ${latest} is ${ageDays} days old (limit ${MAX_AGE_DAYS})`);
  }
}

if (problems.length) {
  for (const p of problems) process.stderr.write(`deps:check  ${p}\n`);
  process.exit(1);
}
process.stdout.write(
  `deps:check  ok (${declared.size} dependencies documented${online ? ', release ages within limit' : ''})\n`,
);
