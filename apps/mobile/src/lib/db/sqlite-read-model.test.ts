import {
  columnNamesOf,
  namedExerciseOf,
  TABLE_NAME,
  userSettingsSchema,
} from '@tally/shared/model';
import {
  makeCatalog,
  makeExercise,
  makeFinishedWorkout,
  makeSettings,
  makeWorkout,
  makeWorkoutExercise,
  SQUAT,
  testUuid,
} from '@tally/shared/testing';
import { describe, expect, it } from 'vitest';

import { storeShippedCatalog } from './catalog-store';
import { createSqliteReadModel } from './sqlite-read-model';
import { countingDb } from './testing/counting-db';
import { openMigratedNodeDb } from './testing/node-local-db';
import { plansOf } from './testing/plans-of';
import { seedChanges } from './testing/seed';
import { writeRowChanges } from './write-row-changes';

describe('the SQLite read model', () => {
  it('reads the settings row with its booleans and answers null without one', () => {
    const db = openMigratedNodeDb();
    const settings = makeSettings({ restTimerEnabled: false });
    writeRowChanges(db, seedChanges({ [TABLE_NAME.UserSettings]: [settings] }));
    const model = createSqliteReadModel(db);
    expect(model.getSettings()).toMatchObject(settings);
    expect(createSqliteReadModel(openMigratedNodeDb()).getSettings()).toBeNull();
  });

  it('finds the workout that runs through its index, whatever the history holds', () => {
    const db = openMigratedNodeDb();
    const history = [901, 902].map((n) => makeFinishedWorkout({ id: testUuid(n) }));
    // The clock was set back before one of them ended.
    history.push(makeFinishedWorkout({ id: testUuid(903), finishedAt: null }));
    writeRowChanges(db, seedChanges({ [TABLE_NAME.Workouts]: history }));
    expect(createSqliteReadModel(db).getRunningWorkout()).toBeNull();
    writeRowChanges(db, seedChanges({ [TABLE_NAME.Workouts]: [makeWorkout()] }));
    const plans = plansOf(db, (watched) => {
      expect(createSqliteReadModel(watched).getRunningWorkout()).toEqual(makeWorkout());
    });
    expect(plans).toEqual([['SCAN workouts USING INDEX workouts_active_idx']]);
  });

  it('counts the finished workouts an exercise of either kind stands in, each once, in one statement', () => {
    const db = countingDb(openMigratedNodeDb());
    storeShippedCatalog(db, makeCatalog(1, SQUAT));
    const model = createSqliteReadModel(db);
    const [DONE, RUNS] = [testUuid(911), testUuid(912)];
    const past = [901, 902].map((n) => makeFinishedWorkout({ id: testUuid(n) }));
    const [first, second] = past.map(({ id }) => id);
    const now = makeWorkout();
    const card = (n: number, workoutId: string | undefined, position: number, key: string) =>
      makeWorkoutExercise({
        id: testUuid(n),
        workoutId: workoutId ?? '',
        position,
        ...namedExerciseOf(key, key !== SQUAT.slug),
      });
    writeRowChanges(
      db,
      seedChanges({
        [TABLE_NAME.Exercises]: [DONE, RUNS].map((id) => makeExercise({ id })),
        [TABLE_NAME.Workouts]: [...past, now],
        [TABLE_NAME.WorkoutExercises]: [
          card(921, first, 0, DONE),
          card(922, first, 1, DONE),
          card(923, first, 2, SQUAT.slug),
          card(924, second, 0, DONE),
          card(925, now.id, 0, DONE),
          card(926, now.id, 1, RUNS),
        ],
      }),
    );
    db.reset();
    expect([DONE, RUNS, SQUAT.slug].map((key) => model.countFinishedWorkouts(key))).toEqual([
      2, 0, 1,
    ]);
    expect(db.statements()).toBe(3);
  });

  it('stores each storage kind with its SQLite type and reads the values back', () => {
    const db = openMigratedNodeDb();
    const settings = makeSettings({ theme: 'night', restTimerEnabled: true, defaultRestSec: 95 });
    writeRowChanges(db, seedChanges({ [TABLE_NAME.UserSettings]: [settings] }));
    const C = columnNamesOf(userSettingsSchema);
    const [types] = db.all(
      `SELECT typeof(${C.theme}) AS text, typeof(${C.defaultRestSec}) AS integer,
         typeof(${C.restTimerEnabled}) AS boolean FROM ${TABLE_NAME.UserSettings}`,
    );
    expect(types).toEqual({ text: 'text', integer: 'integer', boolean: 'integer' });
    const declared = new Map(
      db.all(`PRAGMA table_info(${TABLE_NAME.UserSettings})`).map((c) => [c.name, c.type]),
    );
    expect([C.theme, C.defaultRestSec, C.restTimerEnabled].map((c) => declared.get(c))).toEqual([
      'TEXT',
      'INTEGER',
      'INTEGER',
    ]);
    expect(createSqliteReadModel(db).getSettings()).toMatchObject({
      theme: 'night',
      restTimerEnabled: true,
      defaultRestSec: 95,
    });
  });
});
