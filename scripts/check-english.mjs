// pnpm english:check — documentation and code comments are English (CLAUDE.md, "Invariants"). Fails on
// Cyrillic in Markdown prose, in TS/JS comments and in YAML comments. Data paths (i18n catalogs,
// voice grammar, fixtures) are skipped; string literals in code are data and never checked. A
// quoted example ("…", «…», „…“, `…`) inside prose or a comment is allowed: it quotes a UI string.
// Exit 1 on any problem.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const CYRILLIC = /[Ѐ-ӿ]/;
const QUOTED = /"[^"\n]*"|«[^»\n]*»|„[^“”\n]*[“”]|`[^`\n]*`/g;
const DATA_PATHS = [/\/i18n\/messages\//, /\/grammar\//, /\/fixtures?\//];
const TS_EXT = /\.(ts|tsx|mts|cts|js|jsx|mjs|cjs|json5)$/;

const problems = [];
const lineOf = (text, pos) => text.slice(0, pos).split('\n').length;
const report = (file, text, pos, piece) => {
  if (CYRILLIC.test(piece.replace(QUOTED, ''))) {
    problems.push(`${file}:${lineOf(text, pos)}: ${piece.trim().split('\n')[0].slice(0, 100)}`);
  }
};

const tsComments = (file, text) => {
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, false);
  const seen = new Set();
  const visit = (node) => {
    for (const at of [node.pos, node.end]) {
      const ranges = [
        ...(ts.getLeadingCommentRanges(text, at) ?? []),
        ...(ts.getTrailingCommentRanges(text, at) ?? []),
      ];
      for (const r of ranges) {
        if (seen.has(r.pos)) continue;
        seen.add(r.pos);
        report(file, text, r.pos, text.slice(r.pos, r.end));
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  visit(source.endOfFileToken);
};

const hashComments = (file, text) => {
  let pos = 0;
  for (const line of text.split('\n')) {
    const hash = line.search(/(^|\s)#/);
    if (hash !== -1) report(file, text, pos + hash, line.slice(hash));
    pos += line.length + 1;
  }
};

const markdown = (file, text) => {
  let pos = 0;
  let fenced = false;
  for (const line of text.split('\n')) {
    if (/^\s*```/.test(line)) fenced = !fenced;
    else if (!fenced) report(file, text, pos, line);
    pos += line.length + 1;
  }
};

const files = execFileSync('git', ['ls-files'], { cwd: ROOT, encoding: 'utf8' })
  .split('\n')
  .filter((f) => f && !DATA_PATHS.some((p) => p.test(`/${f}`)));
for (const file of files) {
  const check = TS_EXT.test(file)
    ? tsComments
    : /\.ya?ml$/.test(file)
      ? hashComments
      : file.endsWith('.md')
        ? markdown
        : null;
  if (!check) continue;
  const text = readFileSync(join(ROOT, file), 'utf8');
  if (CYRILLIC.test(text)) check(file, text);
}

if (problems.length) {
  process.stderr.write(`english:check — ${problems.length} non-English comment/doc line(s):\n`);
  for (const p of problems) process.stderr.write(`  ${p}\n`);
  process.exit(1);
}
process.stdout.write('english:check — ok\n');
