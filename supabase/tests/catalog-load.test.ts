import source from '@tally/shared/catalog.json';
import { CYCLING, DEADLIFT, JUMP_ROPE, makeCatalog, PLANK, SQUAT } from '@tally/shared/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { CATALOG_LOAD_REFUSAL, catalogLoadSql } from '../seed/catalog-load';
import { type Row, SchemaDb, sqlStateOf } from './harness';

// The loader of the catalog (seed/catalog-load.ts) on the replayed migrations: the content it leaves,
// the stamps by which phones find a change, and what it refuses. The rows expected are spelled here.

const TABLES = ['catalog_exercises', 'catalog_exercise_names', 'catalog_exercise_synonyms'];

const RETIRED_PLANK = { ...PLANK, isRetired: true };
const PLANK_NAMES = [
  { locale: 'en', name: 'Plank' },
  { locale: 'pl', name: 'Deska' },
  { locale: 'ru', name: 'Планка' },
];
const plankNames = (of: SchemaDb) =>
  of.admin(`select locale, name from public.catalog_exercise_names
    where exercise_slug = 'plank' order by locale`);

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
    expect(await load(makeCatalog(3, SQUAT, JUMP_ROPE, DEADLIFT, CYCLING))).toMatchObject({
      version: 3,
    });
    const none = { records_distance: false, records_time: false, records_reps: false };
    const live = { is_retired: false, catalog_version: 3 };
    expect(await db.admin('select * from public.catalog_exercises order by slug')).toEqual([
      {
        slug: 'cycling',
        type: 'cardio',
        equipment: null,
        muscle_group: null,
        ...none,
        records_distance: true,
        ...live,
      },
      {
        slug: 'deadlift',
        type: 'weight_reps',
        equipment: 'barbell',
        muscle_group: 'hamstrings',
        ...none,
        ...live,
      },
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
    ['a field', { ...PLANK, muscleGroup: 'glutes' }],
    ['a name', { ...PLANK, names: { ...PLANK.names, pl: 'Plank' } }],
    ['a synonym more', { ...PLANK, synonyms: { ...PLANK.synonyms, en: ['front plank'] } }],
    ['a synonym fewer', { ...PLANK, synonyms: { ru: [], en: [], pl: [] } }],
  ])('stamps the exercise that changed and no other: %s', async (_, changed) => {
    await load(makeCatalog(1, SQUAT, PLANK));
    await load(makeCatalog(2, SQUAT, changed));
    expect(await stamps()).toEqual({ squat: [1, false], plank: [2, false] });
    // What a fresh database would hold, but for the stamps.
    const contents = async (of: SchemaDb) =>
      Promise.all(
        TABLES.slice(1).map((t) => of.admin(`select * from public.${t} order by 1, 2, 3`)),
      );
    const fresh = await SchemaDb.create();
    await fresh.adminScript(catalogLoadSql(makeCatalog(2, SQUAT, changed)));
    expect(await contents(db)).toEqual(await contents(fresh));
    await fresh.close();
  });

  it('retires a marked entry with its names, once, and brings it back without the mark', async () => {
    await load(makeCatalog(1, SQUAT, PLANK));
    expect(await load(makeCatalog(2, SQUAT, RETIRED_PLANK))).toMatchObject({ version: 2 });
    expect(await stamps()).toEqual({ squat: [1, false], plank: [2, true] });
    expect(await plankNames(db)).toEqual(PLANK_NAMES);
    await load(makeCatalog(3, SQUAT, RETIRED_PLANK));
    expect(await stamps()).toEqual({ squat: [1, false], plank: [2, true] });
    await load(makeCatalog(4, SQUAT, PLANK));
    expect(await stamps()).toEqual({ squat: [1, false], plank: [4, false] });
  });

  it('gives a rebuilt database the retired exercises too, with their names', async () => {
    const loaded = await load(makeCatalog(2, SQUAT, RETIRED_PLANK));
    expect([Number(loaded?.exercises), Number(loaded?.changed)]).toEqual([1, 2]);
    expect(await stamps()).toEqual({ squat: [2, false], plank: [2, true] });
    expect(await plankNames(db)).toEqual(PLANK_NAMES);
  });

  it('refuses a source without an exercise loaded before, a retired one too', async () => {
    await load(makeCatalog(1, SQUAT, PLANK));
    const live = await everything();
    expect(await refusalOf(makeCatalog(2, SQUAT))).toBe(CATALOG_LOAD_REFUSAL.Missing.sqlState);
    expect(await refusalOf(makeCatalog(1, SQUAT))).toBe(CATALOG_LOAD_REFUSAL.Missing.sqlState);
    expect(await everything()).toEqual(live);
    await load(makeCatalog(2, SQUAT, RETIRED_PLANK));
    const retired = await everything();
    expect(await refusalOf(makeCatalog(3, SQUAT))).toBe(CATALOG_LOAD_REFUSAL.Missing.sqlState);
    expect(await everything()).toEqual(retired);
    expect(await db.admin('select version from public.catalog_versions order by 1')).toEqual([
      { version: 1 },
      { version: 2 },
    ]);
  });

  it.each([
    ['another type', PLANK, { ...PLANK, type: 'bodyweight' }],
    ['another type, once retired', RETIRED_PLANK, { ...RETIRED_PLANK, type: 'bodyweight' }],
    ['another type as it is retired', PLANK, { ...RETIRED_PLANK, type: 'bodyweight' }],
    ['one cardio field fewer', JUMP_ROPE, { ...JUMP_ROPE, cardioFields: ['time'] }],
    ['a cardio field more', CYCLING, { ...CYCLING, cardioFields: ['distance', 'reps'] }],
    ['another cardio field', CYCLING, { ...CYCLING, cardioFields: ['time'] }],
  ])('refuses an exercise loaded before with %s', async (_, loaded, redefined) => {
    await load(makeCatalog(1, SQUAT, loaded));
    const before = await everything();
    expect(await refusalOf(makeCatalog(2, SQUAT, redefined))).toBe(
      CATALOG_LOAD_REFUSAL.Redefined.sqlState,
    );
    expect(await everything()).toEqual(before);
    expect(await db.admin('select version from public.catalog_versions')).toEqual([{ version: 1 }]);
  });

  it('refuses a changed content under a loaded version, and an older version', async () => {
    await load(makeCatalog(1, SQUAT, PLANK));
    // A version that changed no exercise counts as loaded: a phone may hold it.
    await load(makeCatalog(3, SQUAT, PLANK));
    const before = await everything();
    const renamed = { ...SQUAT, names: { ...SQUAT.names, en: 'Back squat' } };
    expect(await refusalOf(makeCatalog(3, renamed, PLANK))).toBe(
      CATALOG_LOAD_REFUSAL.NotRaised.sqlState,
    );
    expect(await refusalOf(makeCatalog(3, SQUAT, RETIRED_PLANK))).toBe(
      CATALOG_LOAD_REFUSAL.NotRaised.sqlState,
    );
    expect(await refusalOf(makeCatalog(2, SQUAT, PLANK))).toBe(CATALOG_LOAD_REFUSAL.Older.sqlState);
    expect(await everything()).toEqual(before);
    await load(makeCatalog(4, renamed, PLANK));
    expect(await stamps()).toEqual({ squat: [4, false], plank: [1, false] });
  });

  it('makes no script of an invalid source', () => {
    expect(() => catalogLoadSql({ catalogVersion: 1, exercises: [] })).toThrow();
  });
});
