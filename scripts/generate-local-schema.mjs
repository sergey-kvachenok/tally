// Writes the phone's local migration from the row schemas. The renderer is
// apps/mobile/src/lib/db/schema/local-schema-module.ts (TypeScript importing workspace
// packages), loaded through Vite's module runner, the TS runtime vitest already uses;
// local-schema.test.ts checks the committed file and never writes it.
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { runnerImport } from 'vite';

import { writeGeneratedModule } from './write-generated-module.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const RENDERER = join(ROOT, 'apps/mobile/src/lib/db/schema/local-schema-module.ts');

const { module } = await runnerImport(RENDERER, { configFile: false, logLevel: 'error' });
const target = join(dirname(RENDERER), module.GENERATED_SCHEMA_FILE);
const text = module.localSchemaModuleText();
writeGeneratedModule(ROOT, target, text);
