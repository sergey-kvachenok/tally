// pnpm catalog:release — records the exercise catalog of the source as released. The record is
// released-catalog.generated.json beside the source; what it says and what is refused:
// packages/shared/src/catalog/release.ts. It is run with every change of the source, in the same pull
// request. What was released is the record of origin/develop, fetched first, never the one of the
// working tree. When it cannot be read, or refuses the source, nothing is written.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

import { format, resolveConfig } from 'prettier';
import { runnerImport } from 'vite';

import { writeGeneratedModule } from './write-generated-module.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SHARED = join(ROOT, 'packages/shared/src');
const RECORD = join(SHARED, 'catalog/released-catalog.generated.json');

const load = async (file) =>
  (await runnerImport(join(SHARED, file), { configFile: false, logLevel: 'error' })).module;

/** The text of the record on origin/develop as it is now. */
const releasedText = () => {
  const git = (...args) =>
    execFileSync('git', args, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  try {
    git('fetch', '--quiet', 'origin', 'develop');
    return git('show', `origin/develop:${relative(ROOT, RECORD)}`);
  } catch (error) {
    process.stderr.write(
      `catalog:release — FAILED, nothing written: no record of origin/develop to compare with.\n${error.message}\n`,
    );
    process.exit(1);
  }
};

const { catalogSeedSchema } = await load('model/catalog-seed.ts');
const release = await load('catalog/release.ts');

const seed = catalogSeedSchema.parse(
  JSON.parse(readFileSync(join(SHARED, 'catalog/catalog.json'), 'utf8')),
);
const released = release.releasedCatalogSchema.parse(JSON.parse(releasedText()));
const refusals = release.catalogReleaseRefusals(seed, released);
if (refusals.length > 0) {
  process.stderr.write('catalog:release — REFUSED, nothing written:\n');
  for (const refusal of refusals) process.stderr.write(`  ${release.refusalText(refusal)}\n`);
  process.exit(1);
}
const text = await format(JSON.stringify(release.releasedCatalogOf(seed)), {
  ...(await resolveConfig(RECORD)),
  filepath: RECORD,
});
writeGeneratedModule(ROOT, RECORD, text);
