// Writes the generated blocks of the server's migrations from the row schemas. The renderer is
// supabase/schema/migration-blocks.ts (TypeScript importing workspace packages), loaded through
// Vite's module runner, the TS runtime vitest already uses; the schema tests check the committed
// blocks and never write them.
import { writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

import { runnerImport } from 'vite';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const RENDERER = join(ROOT, 'supabase/schema/migration-blocks.ts');

const { module } = await runnerImport(RENDERER, { configFile: false, logLevel: 'error' });
const committed = module.readMigrations();
for (const [index, file] of module.renderMigrations(committed).entries()) {
  if (file.text === committed[index].text) continue;
  const target = join(module.MIGRATIONS_DIR, file.name);
  writeFileSync(target, file.text);
  process.stdout.write(`${relative(ROOT, target)} written\n`);
}
process.stdout.write('server migrations: generated blocks up to date\n');
