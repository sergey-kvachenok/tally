import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { CATALOG_SIZE_MAX, CATALOG_SIZE_MIN, catalogSeedSchema } from '@tally/shared/model';
import { describe, expect, it } from 'vitest';

const CATALOG_SOURCE = join(import.meta.dirname, '..', 'seed', 'catalog.json');
const seed = catalogSeedSchema.parse(JSON.parse(readFileSync(CATALOG_SOURCE, 'utf8')));

describe('catalog.json', () => {
  it('holds 100–150 exercises with unique slugs', () => {
    expect(seed.exercises.length).toBeGreaterThanOrEqual(CATALOG_SIZE_MIN);
    expect(seed.exercises.length).toBeLessThanOrEqual(CATALOG_SIZE_MAX);
    expect(new Set(seed.exercises.map((e) => e.slug)).size).toBe(seed.exercises.length);
  });

  it('never lists the primary muscle among the secondary ones', () => {
    expect(seed.exercises.filter((e) => e.secondary.includes(e.primary))).toEqual([]);
  });
});
