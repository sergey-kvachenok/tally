import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import source from '../seed/catalog.json';
import { CATALOG_LOAD_REFUSAL, catalogLoadSql } from '../seed/catalog-load';
import { type Row, SchemaDb, sqlStateOf } from './harness';

// The loader of the catalog (seed/catalog-load.ts) on the replayed migrations: the content it leaves,
// the stamps by which phones find a change, and what it refuses. The rows expected are spelled here.

const squat = {
  slug: 'squat',
  type: 'weight_reps',
  equipment: null,
  muscleGroup: 'quads',
  names: { ru: 'Присед', en: 'Squat', pl: 'Przysiad' },
  synonyms: { ru: [], en: ["farmer's squat"], pl: [] },
};
const plank = {
  slug: 'plank',
  type: 'time',
  muscleGroup: 'core',
  names: { ru: 'Планка', en: 'Plank', pl: 'Deska' },
  synonyms: { ru: ['планка на локтях'], en: [], pl: [] },
};
const jumpRope = {
  slug: 'jump-rope',
  type: 'cardio',
  cardioFields: ['time', 'reps'],
  names: { ru: 'Скакалка', en: 'Jump rope', pl: 'Skakanka' },
  synonyms: { ru: [], en: [], pl: [] },
};
const catalog = (catalogVersion: number, ...exercises: readonly object[]) => ({
  catalogVersion,
  exercises,
});

const TABLES = ['catalog_exercises', 'catalog_exercise_names', 'catalog_exercise_synonyms'];

describe('the load of the catalog', () => {
  let db: SchemaDb;
  beforeEach(async () => {
    db = await SchemaDb.create();
  });
  afterEach(async () => db.close());

  const load = async (from: unknown) => (await db.adminScript(catalogLoadSql(from)))[0];
  /** Loads as the script does, and leaves the session usable after a refusal. */
  const refusalOf = async (from: unknown) => {
    const code = await load(from).then(() => 'loaded', sqlStateOf);
    await db.adminScript('rollback; select 1 as usable');
    return code;
  };
  /** Every row with the transaction that last wrote it: a row written again is another one. */
  const everything = async () => {
    const read = [...TABLES, 'catalog_versions'].map((table) =>
      db.admin(`select t.xmin::text as written, t.* from public.${table} t order by t::text`),
    );
    return Promise.all(read);
  };
  /** By slug: the version an exercise is stamped with and whether it is retired. */
  const stamps = async (): Promise<Row> => {
    const rows = await db.admin('select * from public.catalog_exercises');
    return Object.fromEntries(
      rows.map((row) => [String(row.slug), [row.catalog_version, row.is_retired]]),
    );
  };

  it('writes each entry as its rows', async () => {
    expect(await load(catalog(3, squat, jumpRope))).toMatchObject({ version: 3 });
    const none = { records_distance: false, records_time: false, records_reps: false };
    const live = { is_retired: false, catalog_version: 3 };
    expect(await db.admin('select * from public.catalog_exercises order by slug')).toEqual([
      {
        slug: 'jump-rope',
        type: 'cardio',
        equipment: null,
        muscle_group: null,
        records_distance: false,
        records_time: true,
        records_reps: true,
        ...live,
      },
      {
        slug: 'squat',
        type: 'weight_reps',
        equipment: null,
        muscle_group: 'quads',
        ...none,
        ...live,
      },
    ]);
    expect(
      await db.admin(
        `select locale, name from public.catalog_exercise_names where exercise_slug = 'squat'
         order by locale`,
      ),
    ).toEqual([
      { locale: 'en', name: 'Squat' },
      { locale: 'pl', name: 'Przysiad' },
      { locale: 'ru', name: 'Присед' },
    ]);
    expect(await db.admin('select * from public.catalog_exercise_synonyms')).toEqual([
      { exercise_slug: 'squat', locale: 'en', synonym: "farmer's squat" },
    ]);
  });

  it('loads catalog.json whole; a second load writes no row', async () => {
    const { catalogVersion, exercises } = source;
    const first = await load(source);
    expect(first).toMatchObject({ version: catalogVersion });
    expect([Number(first?.exercises), Number(first?.changed)]).toEqual([
      exercises.length,
      exercises.length,
    ]);
    const before = await everything();
    expect(Number((await load(source))?.changed)).toBe(0);
    expect(await everything()).toEqual(before);
  });

  it.each([
    ['a field', { ...plank, muscleGroup: 'glutes' }],
    ['a name', { ...plank, names: { ...plank.names, pl: 'Plank' } }],
    ['a synonym more', { ...plank, synonyms: { ...plank.synonyms, en: ['front plank'] } }],
    ['a synonym fewer', { ...plank, synonyms: { ru: [], en: [], pl: [] } }],
  ])('stamps the exercise that changed and no other: %s', async (_, changed) => {
    await load(catalog(1, squat, plank));
    await load(catalog(2, squat, changed));
    expect(await stamps()).toEqual({ squat: [1, false], plank: [2, false] });
    // What a fresh database would hold, but for the stamps.
    const contents = async (of: SchemaDb) =>
      Promise.all(
        TABLES.slice(1).map((t) => of.admin(`select * from public.${t} order by 1, 2, 3`)),
      );
    const fresh = await SchemaDb.create();
    await fresh.adminScript(catalogLoadSql(catalog(2, squat, changed)));
    expect(await contents(db)).toEqual(await contents(fresh));
    await fresh.close();
  });

  it('retires a removed entry with its names, once, and brings a returned one back', async () => {
    await load(catalog(1, squat, plank));
    await load(catalog(2, squat));
    expect(await stamps()).toEqual({ squat: [1, false], plank: [2, true] });
    const names = `select count(*)::int as n from public.catalog_exercise_names
      where exercise_slug = 'plank'`;
    expect(await db.admin(names)).toEqual([{ n: 3 }]);
    await load(catalog(3, squat));
    expect(await stamps()).toEqual({ squat: [1, false], plank: [2, true] });
    await load(catalog(4, squat, plank));
    expect(await stamps()).toEqual({ squat: [1, false], plank: [4, false] });
  });

  it('refuses a changed content under a loaded version, and an older version', async () => {
    await load(catalog(1, squat, plank));
    // A version that changed no exercise counts as loaded: a phone may hold it.
    await load(catalog(3, squat, plank));
    const before = await everything();
    const renamed = { ...squat, names: { ...squat.names, en: 'Back squat' } };
    expect(await refusalOf(catalog(3, renamed, plank))).toBe(
      CATALOG_LOAD_REFUSAL.NotRaised.sqlState,
    );
    expect(await refusalOf(catalog(3, squat))).toBe(CATALOG_LOAD_REFUSAL.NotRaised.sqlState);
    expect(await refusalOf(catalog(2, squat, plank))).toBe(CATALOG_LOAD_REFUSAL.Older.sqlState);
    expect(await everything()).toEqual(before);
    await load(catalog(4, renamed, plank));
    expect(await stamps()).toEqual({ squat: [4, false], plank: [1, false] });
  });

  it('makes no script of an invalid source', () => {
    expect(() => catalogLoadSql(catalog(1))).toThrow();
  });
});
