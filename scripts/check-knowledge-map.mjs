// pnpm map:check — verifies that KNOWLEDGE_MAP.md indexes exactly the decision files in
// docs/knowledge-map/decisions/, that nothing else lives in docs/knowledge-map/, and that index
// cells stay short (CLAUDE.md, "Docs and the knowledge map"). Exit 1 on any problem.
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const INDEX = join(ROOT, 'KNOWLEDGE_MAP.md');
const MAP_DIR = join(ROOT, 'docs', 'knowledge-map');
const DECISIONS_DIR_NAME = 'decisions';
const DECISIONS = join(MAP_DIR, DECISIONS_DIR_NAME);
const COLUMNS = ['Topic', 'Decision', 'Search terms'];
const LINK_COLUMN = COLUMNS.indexOf('Decision');
// The Decision cell is a link to the file: [name.md](docs/knowledge-map/decisions/name.md).
const DECISION_LINK = /^\[([^\]]+\.md)\]\(docs\/knowledge-map\/decisions\/([^)]+\.md)\)$/;
const MAX_CELL = 200;

const problems = [];
const fail = (msg) => problems.push(msg);

const isTableRow = (line) => line.startsWith('|') && !/^\|\s*-{3,}/.test(line);
const cellsOf = (line) =>
  line
    .slice(1, -1)
    .split('|')
    .map((c) => c.trim());
const rows = readFileSync(INDEX, 'utf8')
  .split('\n')
  .filter(isTableRow)
  .map(cellsOf)
  .filter((cells) => cells[0] !== COLUMNS[0]);

const indexed = new Set();
for (const cells of rows) {
  if (cells.length !== COLUMNS.length) {
    fail(`index row must have ${COLUMNS.length} cells: ${cells.join(' | ')}`);
    continue;
  }
  const link = DECISION_LINK.exec(cells[LINK_COLUMN] ?? '');
  if (link === null || link[1] !== link[2]) {
    fail(
      `index row needs a link [name.md](docs/knowledge-map/decisions/name.md): ${cells.join(' | ')}`,
    );
    continue;
  }
  const file = link[2];
  if (indexed.has(file)) fail(`index lists ${file} twice`);
  indexed.add(file);
  for (const cell of cells)
    if (cell.length > MAX_CELL) fail(`${file}: index cell over ${MAX_CELL} chars`);
}

const onDisk = readdirSync(DECISIONS).filter((f) => f.endsWith('.md'));
for (const f of indexed)
  if (!onDisk.includes(f)) fail(`index lists ${f} but decisions/${f} is missing`);
for (const f of onDisk) if (!indexed.has(f)) fail(`decisions/${f} has no index row`);
for (const entry of readdirSync(MAP_DIR))
  if (entry !== DECISIONS_DIR_NAME && !entry.startsWith('.'))
    fail(`docs/knowledge-map/${entry}: only decisions/ lives here (no symbol tables)`);

if (problems.length) {
  for (const p of problems) process.stderr.write(`map:check  ${p}\n`);
  process.exit(1);
}
process.stdout.write(`map:check  ok (${onDisk.length} decisions indexed)\n`);
