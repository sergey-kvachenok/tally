import { ROW_CHANGE_OP, type RowChange, type RowWrite } from '@tally/shared/commands';
import { TABLE_NAME } from '@tally/shared/model';
import {
  makeExerciseEdits,
  makeSettings,
  TEST_ID,
  TEST_NOW,
  testIsoAt,
  testUuid,
} from '@tally/shared/testing';
import { describe, expect, it } from 'vitest';

import { createSqliteReadModel } from './sqlite-read-model';
import { openMigratedNodeDb } from './testing/node-local-db';
import { seedChanges } from './testing/seed';
import { writeRowChanges } from './write-row-changes';

const settingsUpdate = (patch: Record<string, unknown>, clientTs: string): RowChange => ({
  table: TABLE_NAME.UserSettings,
  op: ROW_CHANGE_OP.Update,
  id: TEST_ID.User,
  patch,
  clientTs,
});

const withSettings = () => {
  const db = openMigratedNodeDb();
  writeRowChanges(
    db,
    seedChanges({ [TABLE_NAME.UserSettings]: [makeSettings({ defaultRestSec: 90 })] }),
  );
  return { db, model: createSqliteReadModel(db, TEST_ID.User) };
};

describe('writeRowChanges (last write wins through mergeRowChange)', () => {
  it('inserts an upsert and patches only the fields of an update', () => {
    const { db, model } = withSettings();
    writeRowChanges(db, [settingsUpdate({ restTimerEnabled: false }, testIsoAt(10))]);
    expect(model.getSettings(TEST_ID.User)).toMatchObject({
      restTimerEnabled: false,
      defaultRestSec: 90,
      clientTs: testIsoAt(10),
    });
  });

  it('lets an older command write its own fields but never move the clocks back', () => {
    const { db, model } = withSettings();
    writeRowChanges(db, [settingsUpdate({ restTimerEnabled: false }, testIsoAt(10))]);
    writeRowChanges(db, [settingsUpdate({ defaultRestSec: 60 }, testIsoAt(5))]);
    expect(model.getSettings(TEST_ID.User)).toMatchObject({
      restTimerEnabled: false,
      defaultRestSec: 60,
      clientTs: testIsoAt(10),
      updatedAt: testIsoAt(10),
    });
  });

  it('ignores an update of a missing row and deletes on delete', () => {
    const { db, model } = withSettings();
    const del: RowWrite = {
      table: TABLE_NAME.UserSettings,
      op: ROW_CHANGE_OP.Delete,
      id: TEST_ID.User,
      clientTs: testIsoAt(1),
    };
    writeRowChanges(db, [del, settingsUpdate({ restTimerEnabled: false }, testIsoAt(2))]);
    expect(model.getSettings(TEST_ID.User)).toBeNull();
  });

  it('refuses a second row of edits of one catalog exercise in one account, nothing written', () => {
    const { db, model } = withSettings();
    const write = (row: Parameters<typeof makeExerciseEdits>[0]) => {
      writeRowChanges(db, seedChanges({ [TABLE_NAME.ExerciseEdits]: [makeExerciseEdits(row)] }));
    };
    write({ note: 'Пояс' });
    expect(() => {
      write({ id: testUuid(81), note: 'Лямки' });
    }).toThrow('UNIQUE constraint failed: exercise_edits.user_id, exercise_edits.exercise_slug');
    expect(model.rows(TABLE_NAME.ExerciseEdits)).toMatchObject([
      { id: TEST_ID.ExerciseEdits, note: 'Пояс' },
    ]);
    // The same row again, another exercise and another account are not a second one.
    write({ note: 'Стойки' });
    write({ id: testUuid(82), exerciseSlug: 'deadlift' });
    write({ id: testUuid(83), userId: TEST_ID.OtherUser });
    expect(model.rows(TABLE_NAME.ExerciseEdits)).toHaveLength(3);
  });

  it('rolls the whole list back when one change fails', () => {
    const { db, model } = withSettings();
    const changes = [
      settingsUpdate({ defaultRestSec: 30 }, testIsoAt(1)),
      settingsUpdate({ defaultRestSec: { bad: 1 } }, testIsoAt(2)),
    ];
    expect(() => {
      writeRowChanges(db, changes);
    }).toThrow(TypeError);
    expect(model.getSettings(TEST_ID.User)?.defaultRestSec).toBe(90);
  });

  it('drops columns the phone does not have', () => {
    const db = openMigratedNodeDb();
    const settings = { ...makeSettings(), futureColumn: 'x' };
    writeRowChanges(db, seedChanges({ [TABLE_NAME.UserSettings]: [settings] }));
    const model = createSqliteReadModel(db, TEST_ID.User);
    expect(model.getSettings(TEST_ID.User)).toMatchObject({
      ...makeSettings(),
      clientTs: TEST_NOW,
    });
  });
});
