// pnpm db:generate — writes the phone's local migration from the row schemas. The renderer is
// apps/mobile/src/lib/db/schema/local-schema-module.ts (TypeScript importing workspace
// packages), loaded through Vite's module runner, the TS runtime vitest already uses;
// local-schema.test.ts checks the committed file and never writes it.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

import { runnerImport } from 'vite';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const RENDERER = join(ROOT, 'apps/mobile/src/lib/db/schema/local-schema-module.ts');

const { module } = await runnerImport(RENDERER, { configFile: false, logLevel: 'error' });
const target = join(dirname(RENDERER), module.GENERATED_SCHEMA_FILE);
const text = module.localSchemaModuleText();
const changed = readFileSync(target, 'utf8') !== text;
if (changed) writeFileSync(target, text);
process.stdout.write(
  `db:generate  ${relative(ROOT, target)} ${changed ? 'written' : 'unchanged'}\n`,
);
