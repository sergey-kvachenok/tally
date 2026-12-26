import { DEFAULT_SETTINGS, LOCALE, TABLE_NAME, TABLE_NAMES } from '@tally/shared/model';
import {
  fixedClock,
  makeArchivedExercise,
  makeArchivedGroup,
  makeCatalog,
  makeExercise,
  makeExerciseEdits,
  makeExerciseEditSet,
  makeExerciseSet,
  makeGroupPlace,
  makeOwnGroup,
  makeSettings,
  makeWorkout,
  makeWorkoutExercise,
  makeWorkoutSet,
  type MemorySeed,
  SQUAT,
  TEST_ID,
  TEST_NOW,
  testUuid,
} from '@tally/shared/testing';
import { describe, expect, it } from 'vitest';

import type { LocalDb } from '../db/local-db';
import { migrateLocalDb } from '../db/migrate';
import { openMigratedNodeDb } from '../db/testing/node-local-db';
import { seedChanges } from '../db/testing/seed';
import { snapshotLocalDb } from '../db/testing/snapshot';
import { storedCatalog } from '../db/testing/stored-catalog';
import { writeRowChanges } from '../db/write-row-changes';
import { createAppStore } from '../store/app-store';
import { createShownCatalogStore } from '../store/shown-catalog-store';
import { settingsInput } from '../store/testing/harness';
import { createToastStore } from '../store/toast-store';
import { createRuntime } from './create-runtime';

/** The first id the runtime asks for: the owner of the rows of a new phone. */
const MADE_ID = testUuid(501);

const start = (db: LocalDb) => {
  let ids = 500;
  const store = createAppStore();
  const shownCatalog = createShownCatalogStore();
  const runtime = createRuntime({
    db,
    store,
    toasts: createToastStore(),
    shownCatalog,
    locale: LOCALE.Pl,
    shippedCatalog: makeCatalog(1, SQUAT),
    clock: fixedClock(),
    newId: () => testUuid((ids += 1)),
    report: (kind) => {
      throw new Error(`reported: ${kind}`);
    },
  });
  return { ...runtime, shownCatalog, state: store.getState };
};

describe('the first start', () => {
  it('stores the settings in the language of the phone and the catalog, and shows them', () => {
    const db = openMigratedNodeDb();
    const { state, shownCatalog } = start(db);
    expect(state().settings).toEqual({
      userId: MADE_ID,
      locale: 'pl',
      ...DEFAULT_SETTINGS,
      clientTs: TEST_NOW,
      updatedAt: TEST_NOW,
    });
    expect(Object.keys(storedCatalog(db))).toEqual(['squat']);
    expect(shownCatalog.getState().catalog?.map(({ slug }) => slug)).toEqual(['squat']);
  });

  it('is not repeated: the next one keeps the owner and what was changed', () => {
    const db = openMigratedNodeDb();
    start(db).dispatch(settingsInput({ theme: 'night' }));
    const before = snapshotLocalDb(db);
    expect(start(db).state().settings).toMatchObject({ userId: MADE_ID, theme: 'night' });
    expect(snapshotLocalDb(db)).toEqual(before);
  });
});

/**
 * A database as the builds before step 3a left it: the queue of commands with its index, the keys of the
 * account and the sync, written out as they were. Its schema is of version 1 already, so no migration
 * runs on it.
 */
const databaseOfBefore = (owner: Readonly<Record<string, string>>): LocalDb => {
  const db = openMigratedNodeDb();
  db.exec(
    `CREATE TABLE outbox (command_id TEXT NOT NULL PRIMARY KEY, kind TEXT NOT NULL,
       client_ts TEXT NOT NULL, seq INTEGER NOT NULL, envelope TEXT NOT NULL, refusal_reason TEXT);
     CREATE INDEX outbox_order_idx ON outbox (client_ts, seq);`,
  );
  db.run('INSERT INTO outbox VALUES (?, ?, ?, ?, ?, ?)', [
    testUuid(900),
    'StartWorkout',
    TEST_NOW,
    7,
    '{}',
    null,
  ]);
  const meta = {
    device_id: testUuid(3),
    outbox_seq: '7',
    last_client_ts: TEST_NOW,
    first_settings_row: '{}',
    ...owner,
  };
  for (const [key, value] of Object.entries(meta)) {
    db.run('INSERT INTO sync_meta (key, value) VALUES (?, ?)', [key, value]);
  }
  return db;
};

/** A row of every table of the user. */
const ROWS = {
  [TABLE_NAME.UserSettings]: [makeSettings({ theme: 'night' })],
  [TABLE_NAME.OwnGroups]: [makeOwnGroup()],
  [TABLE_NAME.GroupPlaces]: [makeGroupPlace()],
  [TABLE_NAME.ArchivedGroups]: [makeArchivedGroup()],
  [TABLE_NAME.Exercises]: [makeExercise()],
  [TABLE_NAME.ExerciseSets]: [makeExerciseSet({ reps: 8 })],
  [TABLE_NAME.ExerciseEdits]: [makeExerciseEdits({ note: 'Пояс' })],
  [TABLE_NAME.ExerciseEditSets]: [makeExerciseEditSet({ reps: 5 })],
  [TABLE_NAME.ArchivedExercises]: [makeArchivedExercise()],
  [TABLE_NAME.Workouts]: [makeWorkout()],
  [TABLE_NAME.WorkoutExercises]: [makeWorkoutExercise()],
  [TABLE_NAME.WorkoutSets]: [makeWorkoutSet({ reps: 8, doneAt: TEST_NOW })],
} satisfies MemorySeed;

describe('a database of the build before step 3a', () => {
  it.each([
    ['of an account', { user_id: TEST_ID.User, registered_user_id: TEST_ID.User }],
    ['of a phone without one', { provisional_owner_id: TEST_ID.User }],
  ])('%s opens as it is, shows every row and takes a change', (_name, owner) => {
    const db = databaseOfBefore(owner);
    writeRowChanges(db, seedChanges(ROWS), TEST_NOW);
    const before = snapshotLocalDb(db);
    migrateLocalDb(db);
    const { state, dispatch } = start(db);
    const after = snapshotLocalDb(db);
    for (const table of TABLE_NAMES) expect(after[table], table).toEqual(before[table]);
    expect(Object.keys(ROWS).sort()).toEqual([...TABLE_NAMES].sort());
    expect(state()).toMatchObject({
      settings: ROWS[TABLE_NAME.UserSettings][0],
      ownGroups: { [TEST_ID.OwnGroup]: ROWS[TABLE_NAME.OwnGroups][0] },
      groupPlaces: { [TEST_ID.GroupPlace]: ROWS[TABLE_NAME.GroupPlaces][0] },
      archivedGroups: { [TEST_ID.ArchivedGroup]: ROWS[TABLE_NAME.ArchivedGroups][0] },
      exercises: { [TEST_ID.Exercise]: ROWS[TABLE_NAME.Exercises][0] },
      exerciseSets: { [TEST_ID.ExerciseSet]: ROWS[TABLE_NAME.ExerciseSets][0] },
      exerciseSetIds: { [TEST_ID.Exercise]: [TEST_ID.ExerciseSet] },
      exerciseEdits: { [TEST_ID.ExerciseEdits]: ROWS[TABLE_NAME.ExerciseEdits][0] },
      exerciseEditSets: { [TEST_ID.ExerciseEditSet]: ROWS[TABLE_NAME.ExerciseEditSets][0] },
      exerciseEditSetIds: { [TEST_ID.ExerciseEdits]: [TEST_ID.ExerciseEditSet] },
      archivedExercises: { [TEST_ID.ArchivedExercise]: ROWS[TABLE_NAME.ArchivedExercises][0] },
      workouts: { [TEST_ID.Workout]: ROWS[TABLE_NAME.Workouts][0] },
      workoutExercises: { [TEST_ID.WorkoutExercise]: ROWS[TABLE_NAME.WorkoutExercises][0] },
      workoutExerciseIds: { [TEST_ID.Workout]: [TEST_ID.WorkoutExercise] },
      workoutSets: { [TEST_ID.WorkoutSet]: ROWS[TABLE_NAME.WorkoutSets][0] },
      workoutSetIds: { [TEST_ID.WorkoutExercise]: [TEST_ID.WorkoutSet] },
    });
    expect(dispatch(settingsInput({ theme: 'clay' })).ok).toBe(true);
    expect(start(db).state().settings).toMatchObject({ userId: TEST_ID.User, theme: 'clay' });
  });
});
