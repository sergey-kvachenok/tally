import { ROW_CHANGE_OP, type RowChange } from '@tally/shared/commands';
import { TABLE_NAME } from '@tally/shared/model';
import { makeSet, makeSettings, TEST_ID, TEST_NOW, testIsoAt } from '@tally/shared/testing';
import { describe, expect, it } from 'vitest';

import { createSqliteReadModel } from './sqlite-read-model';
import { openMigratedNodeDb } from './testing/node-local-db';
import { seedChanges } from './testing/seed';
import { writeRowChanges } from './write-row-changes';

const setUpdate = (patch: Record<string, unknown>, clientTs: string): RowChange => ({
  table: TABLE_NAME.Sets,
  op: ROW_CHANGE_OP.Update,
  id: TEST_ID.Set,
  patch,
  clientTs,
});

const withSet = () => {
  const db = openMigratedNodeDb();
  writeRowChanges(db, seedChanges({ sets: [makeSet({ reps: 5, weightKg: 50 })] }));
  return { db, model: createSqliteReadModel(db, TEST_ID.User) };
};

describe('writeRowChanges (last write wins through mergeRowChange)', () => {
  it('inserts an upsert and patches only the fields of an update', () => {
    const { db, model } = withSet();
    writeRowChanges(db, [setUpdate({ reps: 8 }, testIsoAt(10))]);
    expect(model.getSet(TEST_ID.Set)).toMatchObject({
      reps: 8,
      weightKg: 50,
      clientTs: testIsoAt(10),
    });
  });

  it('lets an older command write its own fields but never move the clocks back', () => {
    const { db, model } = withSet();
    writeRowChanges(db, [setUpdate({ reps: 8 }, testIsoAt(10))]);
    writeRowChanges(db, [setUpdate({ weightKg: 60 }, testIsoAt(5))]);
    expect(model.getSet(TEST_ID.Set)).toMatchObject({
      reps: 8,
      weightKg: 60,
      clientTs: testIsoAt(10),
      updatedAt: testIsoAt(10),
    });
  });

  it('keeps createdAt when an upsert lands on an existing row', () => {
    const { db, model } = withSet();
    const later = makeSet({ reps: 12, createdAt: testIsoAt(30), clientTs: testIsoAt(30) });
    writeRowChanges(db, seedChanges({ sets: [later] }));
    expect(model.getSet(TEST_ID.Set)).toMatchObject({ reps: 12, createdAt: TEST_NOW });
  });

  it('ignores an update of a missing row and deletes on delete', () => {
    const { db, model } = withSet();
    const del: RowChange = {
      table: TABLE_NAME.Sets,
      op: ROW_CHANGE_OP.Delete,
      id: TEST_ID.Set,
      clientTs: testIsoAt(1),
    };
    writeRowChanges(db, [del, setUpdate({ reps: 3 }, testIsoAt(2))]);
    expect(model.getSet(TEST_ID.Set)).toBeNull();
  });

  it('rolls the whole list back when one change fails', () => {
    const { db, model } = withSet();
    const changes = [
      setUpdate({ reps: 9 }, testIsoAt(1)),
      setUpdate({ reps: { bad: 1 } }, testIsoAt(2)),
    ];
    expect(() => {
      writeRowChanges(db, changes);
    }).toThrow(TypeError);
    expect(model.getSet(TEST_ID.Set)?.reps).toBe(5);
  });

  it('skips server-only tables and drops columns the phone does not have', () => {
    const db = openMigratedNodeDb();
    const event = {
      table: TABLE_NAME.UiEvents,
      op: ROW_CHANGE_OP.Upsert,
      id: TEST_ID.Command,
      row: {},
      clientTs: TEST_NOW,
    } as unknown as RowChange;
    const settings = { ...makeSettings(), futureColumn: 'x' };
    writeRowChanges(db, [event, ...seedChanges({ user_settings: [settings] })]);
    const model = createSqliteReadModel(db, TEST_ID.User);
    expect(model.getSettings(TEST_ID.User)).toMatchObject({
      ...makeSettings(),
      clientTs: TEST_NOW,
    });
  });
});
