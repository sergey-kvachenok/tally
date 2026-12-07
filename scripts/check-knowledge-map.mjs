// pnpm map:check — verifies KNOWLEDGE_MAP.md index <-> docs/knowledge-map/ files, row paths,
// duplicate symbols and cell lengths (CLAUDE.md §3). Exit 1 on any problem.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const INDEX = join(ROOT, 'KNOWLEDGE_MAP.md');
const SHARDS = join(ROOT, 'docs', 'knowledge-map');
const DECISIONS = join(SHARDS, 'decisions');
const MAX_PURPOSE = 300;
const MAX_NOTES = 150;
const PACKAGE_OF_PREFIX = {
  shared: 'packages/shared',
  mobile: 'apps/mobile',
  supabase: 'supabase',
};

const problems = [];
const fail = (msg) => problems.push(msg);

const tableRows = (markdown) =>
  markdown
    .split('\n')
    .filter(
      (l) =>
        l.startsWith('|') && !/^\|\s*-{3,}/.test(l) && !/^\|\s*(Shard|Topic|Symbol)\s*\|/.test(l),
    )
    .map((l) =>
      l
        .slice(1, -1)
        .split('|')
        .map((c) => c.trim()),
    );

const index = readFileSync(INDEX, 'utf8');
const backticked = (cell) => cell.replace(/^`|`$/g, '');
const indexShards = new Set();
const indexDecisions = new Set();
for (const row of tableRows(index)) {
  const name = backticked(row[0] ?? '');
  if (!name.endsWith('.md')) continue;
  if (row.length === 3) indexShards.add(name);
  else if (row.length === 2) indexDecisions.add(name);
}

const onDisk = (dir) => (existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith('.md')) : []);
const diskShards = onDisk(SHARDS);
const diskDecisions = onDisk(DECISIONS);

for (const s of indexShards)
  if (!diskShards.includes(s))
    fail(`index lists shard ${s} but docs/knowledge-map/${s} is missing`);
for (const s of diskShards)
  if (!indexShards.has(s)) fail(`docs/knowledge-map/${s} has no index row`);
for (const d of indexDecisions)
  if (!diskDecisions.includes(d)) fail(`index lists decision ${d} but file is missing`);
for (const d of diskDecisions) if (!indexDecisions.has(d)) fail(`decisions/${d} has no index row`);

const seen = new Map();
for (const shard of diskShards) {
  const prefix = shard.split('-')[0];
  const pkg = PACKAGE_OF_PREFIX[prefix];
  if (!pkg) {
    fail(`${shard}: shard name must start with shared-, mobile- or supabase-`);
    continue;
  }
  for (const row of tableRows(readFileSync(join(SHARDS, shard), 'utf8'))) {
    if (row.length !== 4) {
      fail(`${shard}: row must have 4 cells: ${row.join(' | ')}`);
      continue;
    }
    const [symbol, file, purpose, notes] = row.map(backticked);
    if (!symbol) continue;
    if (seen.has(symbol)) fail(`${shard}: symbol ${symbol} already listed in ${seen.get(symbol)}`);
    seen.set(symbol, shard);
    if (!existsSync(join(ROOT, pkg, file)))
      fail(`${shard}: ${symbol} points at missing file ${pkg}/${file}`);
    if (purpose.length > MAX_PURPOSE) fail(`${shard}: ${symbol} Purpose over ${MAX_PURPOSE} chars`);
    if (notes.length > MAX_NOTES) fail(`${shard}: ${symbol} Notes over ${MAX_NOTES} chars`);
  }
}

if (problems.length) {
  for (const p of problems) process.stderr.write(`map:check  ${p}\n`);
  process.exit(1);
}
process.stdout.write(
  `map:check  ok (${diskShards.length} shards, ${seen.size} symbols, ${diskDecisions.length} decisions)\n`,
);
