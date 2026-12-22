// pnpm db:security — runs the SQL security checks of supabase/checks on a deployed database and fails
// on any row that differs from the expected ones (supabase/schema/security-checks.ts, which the
// schema tests hold the migrations to). The deploy workflow runs it after the migrations.
//
// The connection is psql's own environment (PGHOST, PGPORT, PGUSER, PGDATABASE, PGPASSWORD,
// PGSSLMODE); the role must be `postgres`. The workflow logs are public, so this prints only the rows
// of the checks (names of objects, roles and privileges) and, of a failure, psql's exit status and
// the SQLSTATE: never psql's own text, which names the host and the user.
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { runnerImport } from 'vite';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const REGISTRY = join(ROOT, 'supabase/schema/security-checks.ts');
/** Between the columns of a line: no name holds the unit separator. */
const SEPARATOR = '\u001f';
const CONNECT_TIMEOUT_S = '20';
const RUN_TIMEOUT_MS = 60_000;

const { module } = await runnerImport(REGISTRY, { configFile: false, logLevel: 'error' });
const { SECURITY_CHECKS, checkDifference, securityCheckSql } = module;

/** The rows the one query of a check answers; throws with what may be printed. */
const rowsOf = (check) => {
  const run = spawnSync(
    'psql',
    [
      ...['-X', '-q', '-w', '-A', '-F', SEPARATOR, '-P', 'footer=off'],
      ...['-v', 'ON_ERROR_STOP=1', '-v', 'VERBOSITY=sqlstate'],
      ...['-f', '-'],
    ],
    {
      input: securityCheckSql(check),
      encoding: 'utf8',
      timeout: RUN_TIMEOUT_MS,
      env: { PGCONNECT_TIMEOUT: CONNECT_TIMEOUT_S, ...process.env },
    },
  );
  if (run.error) throw new Error(`psql did not run (${run.error.code ?? 'unknown'})`);
  if (run.status !== 0) {
    const state = /(?:ERROR|FATAL):\s+([0-9A-Z]{5})\s*$/m.exec(run.stderr)?.[1];
    throw new Error(`psql exit ${String(run.status)}, SQLSTATE ${state ?? 'none'}`);
  }
  const [header, ...lines] = run.stdout.split('\n').filter((line) => line !== '');
  if (header === undefined) throw new Error('the check answered no result');
  const columns = header.split(SEPARATOR);
  return lines.map((line) => {
    const values = line.split(SEPARATOR);
    if (values.length !== columns.length)
      throw new Error('the check answered more than one result');
    return Object.fromEntries(columns.map((column, index) => [column, values[index]]));
  });
};

const print = (line) => process.stdout.write(`${line}\n`);
const printRows = (label, rows) => {
  for (const row of rows) print(`    ${label}${Object.values(row).join(' | ')}`);
};

/** Runs one check, prints what it answered and says whether it passed. */
const passes = (check) => {
  let rows;
  try {
    rows = rowsOf(check);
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
