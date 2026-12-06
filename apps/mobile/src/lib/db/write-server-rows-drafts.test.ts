import { ROW_CHANGE_OP, type RowChange } from '@tally/shared/commands';
import { TABLE_NAME, type WorkoutDraft } from '@tally/shared/model';
import { makeSet, TEST_ID, testIsoAt, testUuid } from '@tally/shared/testing';
import { describe, expect, it } from 'vitest';

import { readDeferredRows } from './pull-deferred';
import { openMigratedNodeDb } from './testing/node-local-db';
import { seedChanges } from './testing/seed';
import { touchedKey } from './touched-rows';
import { writeRowChanges } from './write-row-changes';
import { writeServerRows } from './write-server-rows';

const draft: WorkoutDraft = {
  id: TEST_ID.Workout,
  userId: TEST_ID.User,
  workoutExerciseId: TEST_ID.Card,
  setId: TEST_ID.Set,
  weightKg: 100,
  reps: 5,
  seconds: null,
  distanceM: null,
  rpe: null,
  inputUnit: null,
  inputValue: null,
  createdAt: testIsoAt(0),
  updatedAt: testIsoAt(0),
  clientTs: testIsoAt(0),
};

const withDraft = () => {
  const db = openMigratedNodeDb();
  writeRowChanges(db, seedChanges({ sets: [makeSet()], workout_drafts: [draft] }));
  return db;
};
const remove = (table: RowChange['table'], id: string): RowChange => ({
  table,
  op: ROW_CHANGE_OP.Delete,
  id,
  clientTs: testIsoAt(10),
});
const drafts = (db: ReturnType<typeof openMigratedNodeDb>) =>
  db.all('select id from workout_drafts');

describe('server rows and the active-row draft', () => {
  it.each([
    [TABLE_NAME.Sets, TEST_ID.Set],
    [TABLE_NAME.WorkoutExercises, TEST_ID.Card],
    [TABLE_NAME.Workouts, TEST_ID.Workout],
  ] as const)('a deleted %s row takes the draft on it along', (table, id) => {
    const db = withDraft();
    writeServerRows(db, [remove(table, id)]);
    expect(drafts(db)).toEqual([]);
  });

  it('a delete of another row keeps the draft', () => {
    const db = withDraft();
    writeServerRows(db, [remove(TABLE_NAME.Sets, testUuid(49))]);
    expect(drafts(db)).toEqual([{ id: TEST_ID.Workout }]);
  });

  it('a row held when the copies were fetched stays deferred though its command was confirmed since', () => {
    const db = withDraft();
    const held = new Set([touchedKey({ table: TABLE_NAME.Sets, id: TEST_ID.Set })]);
    writeServerRows(db, [remove(TABLE_NAME.Sets, TEST_ID.Set)], held);
    expect(db.all('select id from sets')).toEqual([{ id: TEST_ID.Set }]);
    expect(readDeferredRows(db).map((row) => row.id)).toEqual([TEST_ID.Set]);
  });
});
