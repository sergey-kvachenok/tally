import { CYCLING, DEADLIFT, JUMP_ROPE, makeCatalog, PLANK, SQUAT } from '@tally/shared/testing';
import { describe, expect, it } from 'vitest';

import {
  readCatalog,
  readCatalogEntry,
  storedCatalogVersion,
  storeShippedCatalog,
} from './catalog-store';
import { countingDb } from './testing/counting-db';
import { failingDb, INJECTED_FAILURE } from './testing/failing-db';
import { openMigratedNodeDb } from './testing/node-local-db';
import { snapshotLocalDb } from './testing/snapshot';
import { storedCatalog } from './testing/stored-catalog';

// The copy of the catalog the app ships with, against the one the phone has (catalog-store.ts).

const RENAMED = { ...SQUAT, names: { ...SQUAT.names, ru: 'Приседания' }, synonyms: PLANK.synonyms };

describe('the shipped catalog', () => {
  it('is stored by the first start, each entry as its rows', () => {
    const db = openMigratedNodeDb();
    expect(storedCatalogVersion(db)).toBe(0);
    storeShippedCatalog(db, makeCatalog(3, SQUAT, JUMP_ROPE));
    expect(storedCatalogVersion(db)).toBe(3);
    expect(db.all('SELECT * FROM catalog_exercises ORDER BY slug')).toEqual([
      {
        slug: 'jump-rope',
        type: 'cardio',
        equipment: null,
        muscle_group: null,
        records_distance: 0,
        records_time: 1,
        records_reps: 1,
        is_retired: 0,
        catalog_version: 3,
      },
      {
        slug: 'squat',
        type: 'weight_reps',
        equipment: null,
        muscle_group: 'quads',
        records_distance: 0,
        records_time: 0,
        records_reps: 0,
        is_retired: 0,
        catalog_version: 3,
      },
    ]);
    expect(db.all('SELECT * FROM catalog_exercise_names ORDER BY exercise_slug, locale')).toEqual([
      { exercise_slug: 'jump-rope', locale: 'en', name: 'Jump rope' },
      { exercise_slug: 'jump-rope', locale: 'pl', name: 'Skakanka' },
      { exercise_slug: 'jump-rope', locale: 'ru', name: 'Скакалка' },
      { exercise_slug: 'squat', locale: 'en', name: 'Squat' },
      { exercise_slug: 'squat', locale: 'pl', name: 'Przysiad' },
      { exercise_slug: 'squat', locale: 'ru', name: 'Присед' },
    ]);
  });

  it('keeps the equipment and each field a cardio exercise records', () => {
    const db = openMigratedNodeDb();
    storeShippedCatalog(db, makeCatalog(1, DEADLIFT, CYCLING, JUMP_ROPE));
    expect(
      db.all(
        `SELECT slug, equipment, records_distance, records_time, records_reps
         FROM catalog_exercises ORDER BY slug`,
      ),
    ).toEqual([
      { slug: 'cycling', equipment: null, records_distance: 1, records_time: 0, records_reps: 0 },
      {
        slug: 'deadlift',
        equipment: 'barbell',
        records_distance: 0,
        records_time: 0,
        records_reps: 0,
      },
      { slug: 'jump-rope', equipment: null, records_distance: 0, records_time: 1, records_reps: 1 },
    ]);
  });

  it.each([
    ['the same one', makeCatalog(3, SQUAT, PLANK)],
    ['an older one', makeCatalog(2, RENAMED)],
  ])('%s costs a start one read and writes nothing', (_, shipped) => {
    const db = countingDb(openMigratedNodeDb());
    storeShippedCatalog(db, makeCatalog(3, SQUAT, PLANK));
    const before = snapshotLocalDb(db);
    db.reset();
    storeShippedCatalog(db, shipped);
    expect(db.byOp()).toEqual({ 'select catalog_exercises': 1 });
    expect(snapshotLocalDb(db)).toEqual(before);
  });

  it('a newer one takes the place of the stored one; what it has no more is retired', () => {
    const db = openMigratedNodeDb();
    storeShippedCatalog(db, makeCatalog(1, SQUAT, PLANK));
    storeShippedCatalog(db, makeCatalog(2, RENAMED, JUMP_ROPE));
    expect(storedCatalog(db)).toEqual({
      squat: { version: 2, isRetired: false, ru: 'Приседания', synonyms: ['планка на локтях'] },
      plank: { version: 1, isRetired: true, ru: 'Планка', synonyms: ['планка на локтях'] },
      'jump-rope': { version: 2, isRetired: false, ru: 'Скакалка', synonyms: [] },
    });
  });

  it('is stored whole or not at all, and by the next start', () => {
    const db = failingDb(openMigratedNodeDb());
    storeShippedCatalog(db, makeCatalog(1, SQUAT, PLANK));
    const before = snapshotLocalDb(db);
    db.failOnce('UPDATE catalog_exercises');
    expect(() => {
      storeShippedCatalog(db, makeCatalog(2, RENAMED));
    }).toThrow(INJECTED_FAILURE);
    expect(snapshotLocalDb(db)).toEqual(before);
    storeShippedCatalog(db, makeCatalog(2, RENAMED));
    expect(storedCatalogVersion(db)).toBe(2);
  });
});

describe('the catalog the screens read', () => {
  const NOTHING_RECORDED = { recordsDistance: false, recordsTime: false, recordsReps: false };

  it('is every exercise that is not retired, whole, by one statement per table', () => {
    const db = countingDb(openMigratedNodeDb());
    storeShippedCatalog(db, makeCatalog(1, SQUAT, PLANK, DEADLIFT));
    storeShippedCatalog(db, makeCatalog(2, SQUAT, PLANK, JUMP_ROPE));
    db.reset();
    const catalog = readCatalog(db);
    expect(db.byOp()).toEqual({
      'select catalog_exercises': 1,
      'select catalog_exercise_names': 1,
      'select catalog_exercise_synonyms': 1,
    });
    expect([...catalog].sort((a, b) => a.slug.localeCompare(b.slug))).toEqual([
      {
        slug: 'jump-rope',
        type: 'cardio',
        equipment: null,
        muscleGroup: null,
        recordsDistance: false,
        recordsTime: true,
        recordsReps: true,
        names: { ru: 'Скакалка', en: 'Jump rope', pl: 'Skakanka' },
        synonyms: { ru: [], en: [], pl: [] },
      },
      {
        slug: 'plank',
        type: 'time',
        equipment: null,
        muscleGroup: 'core',
        ...NOTHING_RECORDED,
        names: { ru: 'Планка', en: 'Plank', pl: 'Deska' },
        synonyms: { ru: ['планка на локтях'], en: [], pl: [] },
      },
      {
        slug: 'squat',
        type: 'weight_reps',
        equipment: null,
        muscleGroup: 'quads',
        ...NOTHING_RECORDED,
        names: { ru: 'Присед', en: 'Squat', pl: 'Przysiad' },
        synonyms: { ru: [], en: ["farmer's squat"], pl: [] },
      },
    ]);
  });
});

describe('one exercise of the stored catalog', () => {
  it('is read with its names, also once it is retired; another slug is none', () => {
    const db = openMigratedNodeDb();
    storeShippedCatalog(db, makeCatalog(1, SQUAT, DEADLIFT));
    storeShippedCatalog(db, makeCatalog(2, SQUAT));
    expect(readCatalogEntry(db, 'deadlift')).toMatchObject({
      type: 'weight_reps',
      equipment: 'barbell',
      muscleGroup: 'hamstrings',
      recordsTime: false,
      names: { ru: 'Становая тяга', en: 'Deadlift', pl: 'Martwy ciąg' },
    });
    expect(readCatalogEntry(db, 'flying')).toBeNull();
  });
});
