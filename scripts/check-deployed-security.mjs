// pnpm db:security — runs the SQL security checks of supabase/checks on a deployed database and fails
// on any row that differs from the expected ones (supabase/schema/security-checks.ts, which the
// schema tests hold the migrations to). The deploy workflow runs it after the migrations.
//
// The connection is the environment of psql (psql.mjs); the role must be `postgres`. The workflow logs
// are public: this prints only the rows of the checks (names of objects, roles and privileges) and, of
// a failure, what psql.mjs says of it.
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { runnerImport } from 'vite';

import { psqlRows } from './psql.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const REGISTRY = join(ROOT, 'supabase/schema/security-checks.ts');

const { module } = await runnerImport(REGISTRY, { configFile: false, logLevel: 'error' });
const { SECURITY_CHECKS, checkDifference, securityCheckSql } = module;

const print = (line) => process.stdout.write(`${line}\n`);
const printRows = (label, rows) => {
  for (const row of rows) print(`    ${label}${Object.values(row).join(' | ')}`);
};

/** Runs one check, prints what it answered and says whether it passed. */
const passes = (check) => {
  let rows;
  try {
    rows = psqlRows(securityCheckSql(check));
  } catch (error) {
    print(`FAILED    ${check.file}: ${error instanceof Error ? error.message : 'unknown'}`);
    return false;
  }
  const { missing, unexpected } = checkDifference(check, rows);
  const isOk = missing.length === 0 && unexpected.length === 0;
  const verdict = check.expected === null ? 'recorded' : isOk ? 'ok      ' : 'FAILED  ';
  print(`${verdict}  ${check.file}: ${check.title} (${String(rows.length)} rows)`);
  printRows('', rows);
  printRows('missing: ', missing);
  printRows('unexpected: ', unexpected);
  return isOk;
};

// Every check runs, so one run shows every breach.
const failed = SECURITY_CHECKS.filter((check) => !passes(check));
print(failed.length === 0 ? 'db:security — ok' : `db:security — ${String(failed.length)} FAILED`);
process.exit(failed.length === 0 ? 0 : 1);
