import { makeCatalog, PLANK, SQUAT, TEST_ID } from '@tally/shared/testing';
import { describe, expect, it } from 'vitest';

import { storeShippedCatalog } from '../db/catalog-store';
import { failingDb, INJECTED_FAILURE } from '../db/testing/failing-db';
import { openMigratedNodeDb } from '../db/testing/node-local-db';
import { snapshotLocalDb } from '../db/testing/snapshot';
import { storedCatalog } from '../db/testing/stored-catalog';
import { fetchCatalog } from './catalog-fetch';
import { SYNC_CLASS } from './outcome-class';
import {
  type Answer,
  controlledFetch,
  errorResponse,
  jsonResponse,
  memoryStorage,
  persistedSession,
  rowsResponse,
  testServerClient,
} from './testing/controlled-server';
import { manualTimers } from './testing/manual-timers';

// The fetch of what the server changed in the catalog (catalog-fetch.ts), its answers controlled:
// a complete one is stored with its version, any other changes nothing and the next one is asked for
// the same. Against the server's SQL: supabase/tests/phone-catalog.test.ts.

/** The renamed squat as PostgREST gives it, a column this app does not know included. */
const SQUAT_ROW = {
  slug: 'squat',
  type: 'weight_reps',
  equipment: 'barbell',
  muscle_group: 'quads',
  records_distance: false,
  records_time: false,
  records_reps: false,
  is_retired: false,
  catalog_version: 5,
  a_later_column: 1,
  catalog_exercise_names: [
    { exercise_slug: 'squat', locale: 'ru', name: 'Приседания' },
    { exercise_slug: 'squat', locale: 'en', name: 'Back squat' },
    { exercise_slug: 'squat', locale: 'pl', name: 'Przysiad' },
  ],
  catalog_exercise_synonyms: [{ exercise_slug: 'squat', locale: 'ru', synonym: 'присед' }],
};
const RENAMED = { version: 5, isRetired: false, ru: 'Приседания', synonyms: ['присед'] };

const setup = (answer: Answer) => {
  const db = failingDb(openMigratedNodeDb());
  storeShippedCatalog(db, makeCatalog(2, SQUAT, PLANK));
  const storage = memoryStorage();
  storage.setSession(persistedSession(TEST_ID.User));
  const timers = manualTimers();
  const answers = { next: answer };
  const server = controlledFetch((request) => answers.next(request));
  const client = testServerClient(storage, server.fetch, timers);
  const call = { client, userId: TEST_ID.User, timers, isActive: () => true };
  return { db, server, answers, fetch: () => fetchCatalog(db, call) };
};

const whole: Answer = () => rowsResponse([SQUAT_ROW]);

describe('the fetch of the catalog', () => {
  it('asks for what is above the stored version, as the user, and stores it with its version', async () => {
    const { db, server, fetch } = setup(whole);
    expect(await fetch()).toEqual({ ok: true, isChanged: true });
    expect(storedCatalog(db)).toEqual({
      squat: RENAMED,
      plank: { version: 2, isRetired: false, ru: 'Планка', synonyms: ['планка на локтях'] },
    });
    await fetch();
    const read = (above: number) => ({
      table: 'catalog_exercises',
      query: `?select=*,catalog_exercise_names(*),catalog_exercise_synonyms(*)&catalog_version=gt.${String(above)}`,
    });
    expect(server.reads()).toEqual([read(2), read(5)]);
    expect(server.requests[0]?.authorization).toBe(`Bearer ${TEST_ID.User}`);
  });

  it('stores the equipment and the recorded fields as the server gives them', async () => {
    const slug = 'cycling';
    const cycling = {
      ...SQUAT_ROW,
      slug,
      type: 'cardio',
      equipment: null,
      muscle_group: null,
      records_distance: true,
      catalog_exercise_names: SQUAT_ROW.catalog_exercise_names.map((row) => ({
        ...row,
        exercise_slug: slug,
      })),
      catalog_exercise_synonyms: [],
    };
    const { db, fetch } = setup(() => rowsResponse([SQUAT_ROW, cycling]));
    expect(await fetch()).toEqual({ ok: true, isChanged: true });
    expect(
      db.all(
        `SELECT slug, equipment, records_distance, records_time, records_reps
         FROM catalog_exercises WHERE catalog_version = 5 ORDER BY slug`,
      ),
    ).toEqual([
      { slug, equipment: null, records_distance: 1, records_time: 0, records_reps: 0 },
      {
        slug: 'squat',
        equipment: 'barbell',
        records_distance: 0,
        records_time: 0,
        records_reps: 0,
      },
    ]);
  });

  it('writes nothing when nothing is newer', async () => {
    const { db, fetch } = setup(() => rowsResponse([]));
    const before = snapshotLocalDb(db);
    expect(await fetch()).toEqual({ ok: true, isChanged: false });
    expect(snapshotLocalDb(db)).toEqual(before);
  });

  const { catalog_exercise_names: names } = SQUAT_ROW;
  it.each<[string, Answer, string]>([
    ['no network', () => Promise.reject(new TypeError('no network')), SYNC_CLASS.Network],
    ['a server error', () => errorResponse(500, 'XX000'), SYNC_CLASS.Retry],
    ['an answer of another form', () => jsonResponse(200, {}), SYNC_CLASS.Malformed],
    ['a row limit', () => rowsResponse([SQUAT_ROW], 2), SYNC_CLASS.Malformed],
    ['a limit that left no row', () => rowsResponse([], 2), SYNC_CLASS.Malformed],
    [
      'a type added later, beside a known row',
      () => rowsResponse([SQUAT_ROW, { ...SQUAT_ROW, slug: 'yoga', type: 'stretching' }]),
      SYNC_CLASS.Malformed,
    ],
    [
      'an exercise without one of its names',
      () => rowsResponse([{ ...SQUAT_ROW, catalog_exercise_names: names.slice(1) }]),
      SYNC_CLASS.Malformed,
    ],
    [
      'an exercise with two names in one language and none in another',
      () =>
        rowsResponse([
          {
            ...SQUAT_ROW,
            catalog_exercise_names: names.map((row) =>
              row.locale === 'en' ? { ...row, locale: 'ru' } : row,
            ),
          },
        ]),
      SYNC_CLASS.Malformed,
    ],
    [
      'a name of another exercise',
      () =>
        rowsResponse([
          {
            ...SQUAT_ROW,
            catalog_exercise_names: names.map((row) =>
              row.locale === 'en' ? { ...row, exercise_slug: 'plank' } : row,
            ),
          },
        ]),
      SYNC_CLASS.Malformed,
    ],
    [
      'a synonym of another exercise',
      () =>
        rowsResponse([
          {
            ...SQUAT_ROW,
            catalog_exercise_synonyms: [{ exercise_slug: 'plank', locale: 'ru', synonym: 'x' }],
          },
        ]),
      SYNC_CLASS.Malformed,
    ],
    ['an exercise twice', () => rowsResponse([SQUAT_ROW, SQUAT_ROW]), SYNC_CLASS.Malformed],
  ])('%s changes nothing, and the next fetch asks again', async (_, answer, cls) => {
    const { db, server, answers, fetch } = setup(answer);
    const before = snapshotLocalDb(db);
    expect(await fetch()).toMatchObject({ ok: false, cls });
    expect(snapshotLocalDb(db)).toEqual(before);
    answers.next = whole;
    expect(await fetch()).toEqual({ ok: true, isChanged: true });
    expect(storedCatalog(db).squat).toEqual(RENAMED);
    expect(server.reads()[1]).toEqual(server.reads()[0]);
  });

  it('a write SQLite failed leaves the rows and the version as they were', async () => {
    const { db, fetch } = setup(whole);
    const before = snapshotLocalDb(db);
    db.failOnce('INSERT INTO catalog_exercise_synonyms');
    await expect(fetch()).rejects.toThrow(INJECTED_FAILURE);
    expect(snapshotLocalDb(db)).toEqual(before);
  });

  it('an answer that arrives after a newer one was stored is dropped', async () => {
    const { db, fetch } = setup(() => {
      storeShippedCatalog(db, makeCatalog(7, SQUAT));
      return rowsResponse([SQUAT_ROW]);
    });
    expect(await fetch()).toEqual({ ok: true, isChanged: false });
    expect(storedCatalog(db).squat).toMatchObject({ version: 7, ru: 'Присед' });
  });
});
