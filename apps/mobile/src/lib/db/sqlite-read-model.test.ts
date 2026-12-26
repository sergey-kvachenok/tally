import { columnNamesOf, TABLE_NAME, userSettingsSchema } from '@tally/shared/model';
import { makeFinishedWorkout, makeSettings, makeWorkout, testUuid } from '@tally/shared/testing';
import { describe, expect, it } from 'vitest';

import { createSqliteReadModel } from './sqlite-read-model';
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
