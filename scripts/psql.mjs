// The one way a script asks a deployed database: SQL through psql, whose own environment is the
// connection (PGHOST, PGPORT, PGUSER, PGDATABASE, PGPASSWORD, PGSSLMODE). The workflow logs are
// public, so an error says only psql's exit status and the SQLSTATE: never psql's own text, which
// names the host and the user.
import { spawnSync } from 'node:child_process';

/** Between the columns of a line: no value holds the unit separator. */
const SEPARATOR = '\u001f';
const CONNECT_TIMEOUT_S = '20';
const RUN_TIMEOUT_MS = 60_000;

/** The rows of the one query of `sql` that answers any, every value as text. */
export const psqlRows = (sql) => {
  const run = spawnSync(
    'psql',
    [
      ...['-X', '-q', '-w', '-A', '-F', SEPARATOR, '-P', 'footer=off'],
      ...['-v', 'ON_ERROR_STOP=1', '-v', 'VERBOSITY=sqlstate'],
      ...['-f', '-'],
    ],
    {
      input: sql,
      encoding: 'utf8',
      timeout: RUN_TIMEOUT_MS,
      env: { PGCONNECT_TIMEOUT: CONNECT_TIMEOUT_S, ...process.env },
    },
  );
  // A psql that could not connect closes its input unread (EPIPE): its exit status says more.
  if (run.error && run.status === null)
    throw new Error(`psql did not run (${run.error.code ?? 'unknown'})`);
  if (run.status !== 0) {
    const state = /(?:ERROR|FATAL):\s+([0-9A-Z]{5})\s*$/m.exec(run.stderr)?.[1] ?? null;
    throw new Error(`psql exit ${String(run.status)}, SQLSTATE ${state ?? 'none'}`);
  }
  const [header, ...lines] = run.stdout.split('\n').filter((line) => line !== '');
  if (header === undefined) throw new Error('the script answered no result');
  const columns = header.split(SEPARATOR);
  return lines.map((line) => {
    const values = line.split(SEPARATOR);
    if (values.length !== columns.length)
      throw new Error('the script answered more than one result');
    return Object.fromEntries(columns.map((column, index) => [column, values[index]]));
  });
};
