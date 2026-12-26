import {
  ROW_CHANGE_OP,
  ROW_EXISTS,
  type RowChange,
  type RowWrite,
  WRONG_KEY,
} from '@tally/shared/commands';
import { SETTINGS_ROW, TABLE_NAME } from '@tally/shared/model';
import {
  DEADLIFT,
  makeCatalog,
  makeExercise,
  SQUAT,
  makeExerciseEdits,
  makeExerciseSet,
  makeSettings,
  TEST_ID,
  testUuid,
} from '@tally/shared/testing';
import { describe, expect, it } from 'vitest';

import { storeShippedCatalog } from './catalog-store';
import { createSqliteReadModel } from './sqlite-read-model';
import { openMigratedNodeDb } from './testing/node-local-db';
import { seedChanges } from './testing/seed';
import { writeRowChanges } from './write-row-changes';

const settingsUpdate = (patch: Record<string, unknown>): RowChange => ({
  table: TABLE_NAME.UserSettings,
  op: ROW_CHANGE_OP.Update,
  id: SETTINGS_ROW.Phone,
  patch,
});

/** A phone with a catalog and its settings. */
const withSettings = () => {
  const db = openMigratedNodeDb();
  storeShippedCatalog(db, makeCatalog(1, SQUAT, DEADLIFT));
  writeRowChanges(
    db,
    seedChanges({ [TABLE_NAME.UserSettings]: [makeSettings({ defaultRestSec: 90 })] }),
  );
  return { db, model: createSqliteReadModel(db) };
};

describe('writeRowChanges (through mergeRowChange)', () => {
  it('inserts an upsert and patches only the fields of an update', () => {
    const { db, model } = withSettings();
    writeRowChanges(db, [settingsUpdate({ restTimerEnabled: false })]);
    expect(model.getSettings()).toMatchObject({
      restTimerEnabled: false,
      defaultRestSec: 90,
    });
  });

  it('ignores an update of a missing row and deletes on delete', () => {
    const { db, model } = withSettings();
    const del: RowWrite = {
      table: TABLE_NAME.UserSettings,
      op: ROW_CHANGE_OP.Delete,
      id: SETTINGS_ROW.Phone,
    };
    writeRowChanges(db, [del, settingsUpdate({ restTimerEnabled: false })]);
    expect(model.getSettings()).toBeNull();
  });

  it('refuses a second row of edits of one catalog exercise, nothing written', () => {
    const { db, model } = withSettings();
    const write = (row: Parameters<typeof makeExerciseEdits>[0]) => {
      writeRowChanges(db, seedChanges({ [TABLE_NAME.ExerciseEdits]: [makeExerciseEdits(row)] }));
    };
    write({ note: 'Пояс' });
    expect(() => {
      write({ id: testUuid(81), note: 'Лямки' });
    }).toThrow('UNIQUE constraint failed: exercise_edits.exercise_slug');
    expect(model.rows(TABLE_NAME.ExerciseEdits)).toMatchObject([
      { id: TEST_ID.ExerciseEdits, note: 'Пояс' },
    ]);
    // The same row again, and another exercise are not a second one.
    write({ note: 'Стойки' });
    write({ id: testUuid(82), exerciseSlug: 'deadlift' });
    expect(model.rows(TABLE_NAME.ExerciseEdits)).toHaveLength(2);
  });

  it('refuses a new row whose id is taken, nothing written', () => {
    const { db, model } = withSettings();
    const done = makeExerciseSet({ reps: 8 });
    writeRowChanges(
      db,
      seedChanges({ [TABLE_NAME.Exercises]: [makeExercise()], [TABLE_NAME.ExerciseSets]: [done] }),
    );
    const table = TABLE_NAME.ExerciseSets;
    const changes: readonly RowWrite[] = [
      settingsUpdate({ defaultRestSec: 30 }),
      { table, op: ROW_CHANGE_OP.Insert, id: done.id, row: makeExerciseSet({ reps: 1 }) },
    ];
    expect(() => {
      writeRowChanges(db, changes);
    }).toThrow(ROW_EXISTS);
    expect(model.rows(table)).toEqual([done]);
    expect(model.getSettings()?.defaultRestSec).toBe(90);
  });

  it('refuses a change that names another row than the one it writes, nothing written', () => {
    const { db, model } = withSettings();
    const table = TABLE_NAME.Exercises;
    const [there, next] = [makeExercise(), makeExercise({ id: testUuid(61), name: 'Тяга' })];
    writeRowChanges(db, seedChanges({ [table]: [there] }));
    const wrong: readonly RowWrite[] = [
      { table, op: ROW_CHANGE_OP.Insert, id: next.id, row: { ...next, id: there.id } },
      { table, op: ROW_CHANGE_OP.Upsert, id: next.id, row: { ...next, id: there.id } },
      { table, op: ROW_CHANGE_OP.Update, id: there.id, patch: { id: next.id } },
    ];
    for (const change of wrong) {
      expect(() => {
        writeRowChanges(db, [settingsUpdate({ defaultRestSec: 30 }), change]);
      }).toThrow(WRONG_KEY);
    }
    expect(model.rows(table)).toEqual([there]);
    expect(model.getSettings()?.defaultRestSec).toBe(90);
  });

  it('gives a new row the place another one leaves in the same list, whatever their order', () => {
    const { db, model } = withSettings();
    const table = TABLE_NAME.ExerciseEdits;
    const old = makeExerciseEdits({ note: 'Пояс' });
    writeRowChanges(db, seedChanges({ [table]: [old] }));
    const next = makeExerciseEdits({ id: testUuid(81), note: 'Лямки' });
    writeRowChanges(db, [
      { table, op: ROW_CHANGE_OP.Insert, id: next.id, row: next },
      { table, op: ROW_CHANGE_OP.Delete, id: old.id },
    ]);
    expect(model.rows(table)).toEqual([next]);
  });

  it('rolls the whole list back when one change fails', () => {
    const { db, model } = withSettings();
    const changes = [
      settingsUpdate({ defaultRestSec: 30 }),
      settingsUpdate({ defaultRestSec: { bad: 1 } }),
    ];
    expect(() => {
      writeRowChanges(db, changes);
    }).toThrow(TypeError);
    expect(model.getSettings()?.defaultRestSec).toBe(90);
  });

  it('drops columns the phone does not have', () => {
    const db = openMigratedNodeDb();
    const settings = { ...makeSettings(), futureColumn: 'x' };
    writeRowChanges(db, seedChanges({ [TABLE_NAME.UserSettings]: [settings] }));
    const model = createSqliteReadModel(db);
    expect(model.getSettings()).toMatchObject({
      ...makeSettings(),
    });
  });
});
