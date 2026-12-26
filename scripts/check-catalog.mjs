// pnpm catalog:check — whether the exercise catalog may be released over the one on `develop`; what is
// refused: packages/shared/src/catalog/release.ts. It fetches `develop`, prints every refusal with what
// to do, and writes no file. CI runs it on every pull request. Exit 1 on a refusal, and when it cannot
// read either source.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { runnerImport } from 'vite';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SHARED = join(ROOT, 'packages/shared/src');
const SOURCE = 'packages/shared/src/catalog/catalog.json';
/** Where `develop` holds the source until part 2a is merged. Part 2b deletes it. */
const SOURCE_BEFORE_2A = 'supabase/seed/catalog.json';

const load = async (file) =>
  (await runnerImport(join(SHARED, file), { configFile: false, logLevel: 'error' })).module;

const git = (...args) =>
  execFileSync('git', args, {
    cwd: ROOT,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  });
/** The source on `develop` as it is now: FETCH_HEAD, since a shallow clone may track no origin/develop. */
const releasedText = () => {
  git('fetch', '--quiet', 'origin', 'develop');
  const held = git('ls-tree', '--name-only', 'FETCH_HEAD', '--', SOURCE, SOURCE_BEFORE_2A);
  const path = held.split('\n').includes(SOURCE) ? SOURCE : SOURCE_BEFORE_2A;
  return git('show', `FETCH_HEAD:${path}`);
};

try {
  const { catalogSeedSchema } = await load('model/catalog-seed.ts');
  const { catalogReleaseRefusals, comparedCatalogSchema, refusalText } =
    await load('catalog/release.ts');

  const written = JSON.parse(readFileSync(join(ROOT, SOURCE), 'utf8'));
  catalogSeedSchema.parse(written);
  // Both as they are written, so a schema that reads an entry otherwise is no change of the content.
  const source = comparedCatalogSchema.parse(written);
  const released = comparedCatalogSchema.parse(JSON.parse(releasedText()));

  const refusals = catalogReleaseRefusals(source, released);
  if (refusals.length > 0) {
    process.stderr.write(`catalog:check — ${SOURCE} is REFUSED over the one on develop:\n`);
    for (const refusal of refusals) process.stderr.write(`  ${refusalText(refusal)}\n`);
    process.exit(1);
  }
  process.stdout.write(
    `catalog:check — ok: version ${source.catalogVersion} over the released ${released.catalogVersion}\n`,
  );
} catch (error) {
  process.stderr.write(`catalog:check — FAILED, nothing compared: ${error.message}\n`);
  process.exit(1);
}
