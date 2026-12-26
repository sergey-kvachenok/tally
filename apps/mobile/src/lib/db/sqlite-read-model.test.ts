import { columnNamesOf, TABLE_NAME, userSettingsSchema } from '@tally/shared/model';
import {
  makeExercise,
  makeFinishedWorkout,
  makeSettings,
  makeWorkout,
  makeWorkoutExercise,
  testUuid,
} from '@tally/shared/testing';
import { describe, expect, it } from 'vitest';

import { createSqliteReadModel } from './sqlite-read-model';
import { countingDb } from './testing/counting-db';
import { openMigratedNodeDb } from './testing/node-local-db';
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
    let asked = '';
    const all: typeof db.all = (sql, values) => {
      asked = sql;
      return db.all(sql, values);
    };
    expect(createSqliteReadModel({ ...db, all }).getRunningWorkout()).toEqual(makeWorkout());
    const plan = db.all(`EXPLAIN QUERY PLAN ${asked}`).map(({ detail }) => detail);
    expect(plan).toEqual(['SCAN workouts USING INDEX workouts_active_idx']);
  });

  it('says of an own exercise whether a finished workout has it, in one statement', () => {
    const db = countingDb(openMigratedNodeDb());
    const model = createSqliteReadModel(db);
    const [DONE, RUNS, NEVER] = [testUuid(911), testUuid(912), testUuid(913)];
    const [past, now] = [makeFinishedWorkout({ id: testUuid(901) }), makeWorkout()];
    const card = (n: number, workoutId: string, position: number, exerciseId: string) =>
      makeWorkoutExercise({ id: testUuid(n), workoutId, position, exerciseId });
    writeRowChanges(
      db,
      seedChanges({
        [TABLE_NAME.Exercises]: [DONE, RUNS, NEVER].map((id) => makeExercise({ id })),
        [TABLE_NAME.Workouts]: [past, now],
        [TABLE_NAME.WorkoutExercises]: [
          card(921, past.id, 0, DONE),
          card(922, past.id, 1, DONE),
          card(923, now.id, 0, DONE),
          card(924, now.id, 1, RUNS),
        ],
      }),
    );
    db.reset();
    expect([DONE, RUNS, NEVER].map((id) => model.hasFinishedWorkout(id))).toEqual([
      true,
      false,
      false,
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
