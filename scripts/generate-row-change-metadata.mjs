// Writes the client's row-change metadata from the replayed migrations. The renderer is
// supabase/schema/row-change-metadata.ts (TypeScript importing workspace packages), loaded through
// Vite's module runner; the schema tests check the committed module and never write it.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

import { runnerImport } from 'vite';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const RENDERER = join(ROOT, 'supabase/schema/row-change-metadata.ts');

const { module } = await runnerImport(RENDERER, { configFile: false, logLevel: 'error' });
const target = module.GENERATED_METADATA_FILE;
const text = await module.renderedMetadataModule();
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
