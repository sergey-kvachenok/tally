import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { CATALOG_SIZE_MAX, CATALOG_SIZE_MIN, catalogSeedSchema } from '@tally/shared/model';
import { describe, expect, it } from 'vitest';

import { SEED_DIR } from './harness';

const seed = catalogSeedSchema.parse(
  JSON.parse(readFileSync(join(SEED_DIR, 'catalog.json'), 'utf8')),
);
const SEED_SQL = join(SEED_DIR, 'catalog.sql');

describe('catalog.json', () => {
  it('holds 100–150 exercises with unique slugs', () => {
    expect(seed.exercises.length).toBeGreaterThanOrEqual(CATALOG_SIZE_MIN);
    expect(seed.exercises.length).toBeLessThanOrEqual(CATALOG_SIZE_MAX);
    expect(new Set(seed.exercises.map((e) => e.slug)).size).toBe(seed.exercises.length);
  });

  it('never lists the primary muscle among the secondary ones', () => {
    expect(seed.exercises.filter((e) => e.secondary.includes(e.primary))).toEqual([]);
  });

  it('is what catalog.sql was generated from (run pnpm seed:catalog after editing)', () => {
    const sql = readFileSync(SEED_SQL, 'utf8');
    expect(sql).toContain(`(catalog_version ${seed.catalogVersion})`);
    for (const e of seed.exercises) expect(sql).toContain(`'${e.slug}'`);
  });
});
