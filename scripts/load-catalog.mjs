// pnpm db:catalog — makes a database hold the exercise catalog of packages/shared/src/catalog/catalog.json. The deploy
// workflow runs it after the migrations and before the app update; the script it runs, and what it
// refuses, is supabase/seed/catalog-load.ts. The connection is the environment of psql (psql.mjs); the
// role must be `postgres`. It prints the version and two counts, or why nothing was loaded.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { runnerImport } from 'vite';

import { psqlRows } from './psql.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SOURCE = join(ROOT, 'packages/shared/src/catalog/catalog.json');
const LOADER = join(ROOT, 'supabase/seed/catalog-load.ts');

const { module } = await runnerImport(LOADER, { configFile: false, logLevel: 'error' });
const sql = module.catalogLoadSql(JSON.parse(readFileSync(SOURCE, 'utf8')));

try {
  const [loaded] = psqlRows(sql);
  process.stdout.write(
    `db:catalog — ok: version ${loaded.version}, ${loaded.exercises} exercises, ${loaded.changed} changed\n`,
  );
} catch (error) {
  const refusal = Object.values(module.CATALOG_LOAD_REFUSAL).find(
    ({ sqlState }) => sqlState === error.sqlState,
  );
  process.stdout.write(
    `db:catalog — FAILED, nothing loaded: ${refusal?.reason ?? (error instanceof Error ? error.message : 'unknown')}\n`,
  );
  process.exit(1);
}
