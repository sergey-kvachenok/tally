// Writes the client's row-change metadata from the replayed migrations. The renderer is
// supabase/schema/row-change-metadata.ts (TypeScript importing workspace packages), loaded through
// Vite's module runner; the schema tests check the committed module and never write it.
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { runnerImport } from 'vite';

import { writeGeneratedModule } from './write-generated-module.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const RENDERER = join(ROOT, 'supabase/schema/row-change-metadata.ts');

const { module } = await runnerImport(RENDERER, { configFile: false, logLevel: 'error' });
const target = module.GENERATED_METADATA_FILE;
const text = await module.renderedMetadataModule();
writeGeneratedModule(ROOT, target, text);
