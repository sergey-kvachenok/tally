import { join } from 'node:path';

import { type Plugin, runnerImport } from 'vite';
import { describe, expect, it } from 'vitest';

import type * as MigrationBlocks from '../schema/migration-blocks';
import type * as RowChangeMetadata from '../schema/row-change-metadata';

// The server's generators rebuild the generated row-change metadata, so they must run without it:
// their modules are loaded the way the generator scripts load them, with any load of that module
// refused, and the whole rendering runs.

const GENERATED_METADATA = 'row-change-tables.generated';
const SCHEMA_DIR = join(import.meta.dirname, '..', 'schema');

const refuseGeneratedMetadata: Plugin = {
  name: 'refuse-generated-metadata',
  load: (id) => {
    if (id.includes(GENERATED_METADATA)) throw new Error(`A generator loaded ${id}`);
    return null;
  },
};

const load = async <T>(file: string): Promise<T> =>
  (
    await runnerImport<T>(join(SCHEMA_DIR, file), {
      configFile: false,
      logLevel: 'error',
      plugins: [refuseGeneratedMetadata],
    })
  ).module;

describe('the server generators', () => {
  it('render the migration blocks and the row-change metadata without the generated module', async () => {
    const blocks = await load<typeof MigrationBlocks>('migration-blocks.ts');
    expect(blocks.renderMigrations(blocks.readMigrations()).length).toBeGreaterThan(0);
    const metadata = await load<typeof RowChangeMetadata>('row-change-metadata.ts');
    expect(await metadata.renderedMetadataModule()).toContain('export const TABLE_KEY');
  });
});
