// Writes the phone's local migration from the row schemas (its package script: package.json). The renderer is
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
/** The committed text, or null when the file is missing; any other read failure stops the script. */
const committedText = () => {
  try {
    return readFileSync(target, 'utf8');
  } catch (error) {
    if (error instanceof Error && 'code' in error && error.code === 'ENOENT') return null;
    throw error;
  }
};
const changed = committedText() !== text;
if (changed) writeFileSync(target, text);
process.stdout.write(`${relative(ROOT, target)} ${changed ? 'written' : 'unchanged'}\n`);
