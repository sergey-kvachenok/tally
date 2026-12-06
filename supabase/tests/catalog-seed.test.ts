import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import {
  CATALOG_SIZE_MAX,
  CATALOG_SIZE_MIN,
  DEFAULT_STEP_KG_BY_EQUIPMENT,
  DEFAULT_STEP_LB_BY_EQUIPMENT,
  LOCALES,
  catalogSeedSchema,
} from '@tally/shared/model';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { SEED_DIR, SchemaDb } from './harness';
import { USER_A } from './fixtures';

const seed = catalogSeedSchema.parse(
  JSON.parse(readFileSync(join(SEED_DIR, 'catalog.json'), 'utf8')),
);
const SEED_SQL = join(SEED_DIR, 'catalog.sql');

let db: SchemaDb;
beforeAll(async () => {
  db = await SchemaDb.create();
  await db.createUser(USER_A);
  await db.applyFile(SEED_SQL);
});
afterAll(() => db.close());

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

describe('catalog.sql', () => {
  it('loads every exercise with a name per locale and one primary muscle', async () => {
    const [counts] = await db.as<{ exercises: number; names: number; primaries: number }>(
      USER_A,
      `select (select count(*)::int from public.catalog_exercises) as exercises,
              (select count(*)::int from public.catalog_exercise_names) as names,
              (select count(*)::int from public.catalog_exercise_muscles where role = 'primary') as primaries`,
    );
    expect(counts).toEqual({
      exercises: seed.exercises.length,
      names: seed.exercises.length * LOCALES.length,
      primaries: seed.exercises.length,
    });
  });

  it('seeds the default steps of packages/shared per equipment', async () => {
    const rows = await db.admin<{ equipment: string; kg: string; lb: string }>(
      'select distinct equipment, default_step_kg as kg, default_step_lb as lb from public.catalog_exercises',
    );
    for (const r of rows) {
      const equipment = r.equipment as keyof typeof DEFAULT_STEP_KG_BY_EQUIPMENT;
      expect(Number(r.kg)).toBe(DEFAULT_STEP_KG_BY_EQUIPMENT[equipment]);
      expect(Number(r.lb)).toBe(DEFAULT_STEP_LB_BY_EQUIPMENT[equipment]);
    }
  });

  it('is idempotent: a second run changes nothing', async () => {
    const before = await db.admin(
      'select * from public.catalog_exercise_synonyms order by 1, 2, 3',
    );
    await db.applyFile(SEED_SQL);
    const after = await db.admin('select * from public.catalog_exercise_synonyms order by 1, 2, 3');
    expect(after).toEqual(before);
    const retired = await db.admin<{ n: number }>(
      'select count(*)::int as n from public.catalog_exercises where retired_at is not null',
    );
    expect(retired[0]?.n).toBe(0);
  });
});
