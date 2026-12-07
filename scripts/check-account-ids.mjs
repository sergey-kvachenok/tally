// pnpm ids:check — account and project identifiers never appear in the repository (CLAUDE.md,
// "Invariants"): Supabase project refs and organization id, the Sentry organization (slug, numeric id,
// DSN), the EAS project id and owner, Google client and service-account ids. It matches SHAPES,
// so the repository keeps no list of the real values. A placeholder (`<ref>`,
// `$SUPABASE_PROJECT_REF_DEV`, `${{ vars.X }}`) never matches: every rule wants a lowercase
// identifier character where a placeholder starts with `<`, `$`, `{` or an uppercase letter.
// Scans tracked and untracked-but-not-ignored text files. Prints file:line and the rule, never
// the matched text (CI logs are public). Exit 1 on any finding.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

// A Supabase project ref or organization id: 20 lowercase letters, not part of a longer word,
// path or placeholder.
const SUPABASE_ID = /(?<![\w$<{.-])[a-z]{20}(?![\w-])/;
const SUPABASE_CONTEXT = /supabase|project[-_ ]?ref|org(?:anization)?[-_ ]?id/i;
// Host labels that are clearly not a project: documentation and local fixtures.
const SUPABASE_FAKE_HOST = /^(?:example|localhost|your-?project|project-?ref|fake|test)/;
// Sentry hosts that name no organization (docs, regions, the ingest pool).
const SENTRY_GENERIC_HOSTS = new Set([
  'docs',
  'www',
  'de',
  'us',
  'status',
  'blog',
  'develop',
  'ingest',
]);
const SENTRY_GENERIC_PATHS = new Set(['account', 'new']);
// Real Sentry organization ids have many digits; a one-to-three-digit id is a test fixture.
const SENTRY_ORG_ID_MIN_DIGITS = 4;

const RULES = [
  {
    name: 'Supabase host with a project ref',
    re: /(?<![\w$<{-])([a-z0-9][a-z0-9-]*)\.supabase\.(?:co|in)\b/g,
    allow: (label) => SUPABASE_FAKE_HOST.test(label),
  },
  {
    name: 'Supabase ref or organization id next to "supabase" / "project-ref"',
    test: (line) => SUPABASE_CONTEXT.test(line) && SUPABASE_ID.test(line),
  },
  {
    name: 'Sentry ingest host with an organization id',
    re: new RegExp(String.raw`\bo\d{${SENTRY_ORG_ID_MIN_DIGITS},}\.ingest\.`, 'g'),
  },
  { name: 'Sentry DSN', re: /https?:\/\/[0-9a-f]{32}(?::[0-9a-f]{32})?@/g },
  {
    name: 'Sentry organization host',
    re: /(?<![\w$<{.-])([a-z0-9][a-z0-9-]*)\.sentry\.io\b/g,
    allow: (label) => SENTRY_GENERIC_HOSTS.has(label),
  },
  {
    name: 'Sentry organization URL',
    re: /(?<![\w$.-])sentry\.io\/(?:organizations|settings)\/([a-z0-9][a-z0-9-]*)/g,
    allow: (segment) => SENTRY_GENERIC_PATHS.has(segment),
  },
  {
    name: 'Sentry organization in a sentry-cli path',
    re: /\bsentry\s+(?:api|dsn|event|issue|log|project|release|team|trace)s?\b.*?(?<![\w$<{/.-])[a-z0-9][a-z0-9-]*\/[a-z0-9]/g,
  },
  {
    name: 'Sentry organization slug assigned',
    re: /\bSENTRY_ORG\b(?:\s*[=:]\s*|\s+--(?:body|value)[\s=]+)['"]?[a-z0-9]|\borganization\s*:\s*['"][a-z0-9]/g,
  },
  {
    name: 'EAS project id',
    re: /(?:projectId|EAS_PROJECT_ID|u\.expo\.dev\/)\W{0,4}[0-9a-f]{8}-[0-9a-f]{4}-/g,
  },
  { name: 'Expo account', re: /expo\.dev\/(?:accounts\/|@)[a-z0-9]|"owner"\s*:\s*"[a-z0-9]/g },
  { name: 'Google OAuth client id', re: /\d+-[a-z0-9]{32}\.apps\.googleusercontent\.com/g },
  { name: 'Google service account', re: /[a-z0-9-]+@[a-z0-9-]+\.iam\.gserviceaccount\.com/g },
];

const ruleHits = (rule, line) => {
  if (rule.test) return rule.test(line);
  for (const match of line.matchAll(rule.re)) {
    if (!rule.allow || !rule.allow(match[1] ?? '')) return true;
  }
  return false;
};

const scanFile = (file) => {
  const bytes = readFileSync(join(ROOT, file));
  if (bytes.includes(0)) return [];
  const findings = [];
  bytes
    .toString('utf8')
    .split('\n')
    .forEach((line, index) => {
      for (const rule of RULES) {
        if (ruleHits(rule, line)) findings.push(`${file}:${index + 1}: ${rule.name}`);
      }
    });
  return findings;
};

const listFiles = () =>
  execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard', '-z'], {
    cwd: ROOT,
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  })
    .split('\0')
    .filter(Boolean);

// A file deleted in the working tree but still in the index has nothing to scan.
const findings = listFiles()
  .filter((file) => existsSync(join(ROOT, file)))
  .flatMap(scanFile);
if (findings.length) {
  process.stderr.write(
    `ids:check — ${findings.length} account identifier(s) in the repository; move each value ` +
      `to the environment (docs/setup.md, "Identifiers") and use a placeholder:\n`,
  );
  for (const f of findings) process.stderr.write(`  ${f}\n`);
  process.exit(1);
}
process.stdout.write('ids:check — ok\n');
