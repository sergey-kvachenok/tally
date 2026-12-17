// Runs the races of the write path (supabase/races) on a throwaway PostgreSQL of the project's
// major version in Docker: two client sessions per scenario, which PGlite cannot give. The script
// is supabase/races/race-script.ts (TypeScript importing workspace packages), loaded through
// Vite's module runner like the generators. The container is removed whatever happens.
import { execFileSync, spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { runnerImport } from 'vite';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SCRIPT = join(ROOT, 'supabase/races/race-script.ts');
const CONTAINER = `tally-races-${String(process.pid)}`;
const PASSWORD = 'races';
const READY_ATTEMPTS = 120;
const READY_PAUSE_MS = 500;
/** The whole run's ceiling: every wait inside is bounded, so only a defect reaches it. */
const RUN_TIMEOUT_MS = 300_000;

const { module } = await runnerImport(SCRIPT, { configFile: false, logLevel: 'error' });
const image = `postgres:${String(module.projectMajorVersion())}`;
const { user: DB_USER, name: DB_NAME } = module.RACE_DATABASE;
const sql = module.raceScript();

const docker = (args, options = {}) => spawnSync('docker', args, { encoding: 'utf8', ...options });
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Ready once the final server listens on TCP (the image's init server listens on none). */
const waitReady = async () => {
  for (let attempt = 0; attempt < READY_ATTEMPTS; attempt += 1) {
    const probe = docker(['exec', CONTAINER, 'pg_isready', '-h', '127.0.0.1', '-U', DB_USER]);
    if (probe.status === 0) return;
    await sleep(READY_PAUSE_MS);
  }
  throw new Error(`${image} did not become ready`);
};

const removeContainer = () => docker(['rm', '-f', CONTAINER]);
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    removeContainer();
    process.exit(1);
  });
}

/** Starts the database, runs the script and answers psql's exit status. */
const runRaces = async () => {
  execFileSync(
    'docker',
    ['run', '-d', '--rm', '--name', CONTAINER, '-e', `POSTGRES_PASSWORD=${PASSWORD}`, image],
    {
      stdio: ['ignore', 'ignore', 'inherit'],
    },
  );
  await waitReady();
  const run = docker(
    [
      'exec',
      '-i',
      '-e',
      `PGPASSWORD=${PASSWORD}`,
      CONTAINER,
      'psql',
      '-X',
      '-q',
      '-h',
      '127.0.0.1',
      '-U',
      DB_USER,
      '-d',
      DB_NAME,
      '-f',
      '-',
    ],
    { input: sql, timeout: RUN_TIMEOUT_MS },
  );
  process.stdout.write(run.stdout);
  process.stderr.write(run.stderr);
  const status = run.status ?? 1;
  process.stdout.write(
    status === 0 ? `races on ${image}: passed\n` : `races on ${image}: FAILED\n`,
  );
  return status;
};

let status = 1;
try {
  status = await runRaces();
} catch (error) {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
} finally {
  removeContainer();
}
process.exit(status);
