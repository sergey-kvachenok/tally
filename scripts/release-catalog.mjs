// pnpm catalog:release — records the exercise catalog of the source as released. The record is
// released-catalog.generated.json beside the source; what it says and what is refused:
// packages/shared/src/catalog/release.ts. It is run with every change of the source, in the same pull
// request, and writes nothing when the committed record refuses the source.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { format, resolveConfig } from 'prettier';
import { runnerImport } from 'vite';

import { writeGeneratedModule } from './write-generated-module.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SHARED = join(ROOT, 'packages/shared/src');
const RECORD = join(SHARED, 'catalog/released-catalog.generated.json');

const load = async (file) =>
  (await runnerImport(join(SHARED, file), { configFile: false, logLevel: 'error' })).module;
const readJson = (path) => JSON.parse(readFileSync(path, 'utf8'));

const { catalogSeedSchema } = await load('model/catalog-seed.ts');
const release = await load('catalog/release.ts');

const seed = catalogSeedSchema.parse(readJson(join(SHARED, 'catalog/catalog.json')));
const released = release.releasedCatalogSchema.parse(readJson(RECORD));
const refusals = release.catalogReleaseRefusals(seed, released);
if (refusals.length > 0) {
  process.stderr.write(`catalog:release — REFUSED, nothing written:\n`);
  for (const refusal of refusals) process.stderr.write(`  ${release.refusalText(refusal)}\n`);
  process.exit(1);
}
const text = await format(JSON.stringify(release.releasedCatalogOf(seed)), {
  ...(await resolveConfig(RECORD)),
  filepath: RECORD,
});
writeGeneratedModule(ROOT, RECORD, text);
