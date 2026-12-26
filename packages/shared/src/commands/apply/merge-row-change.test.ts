import { describe, expect, it } from 'vitest';

import type { ExerciseSet } from '../../model/exercise';
import { TABLE_NAME } from '../../model/row-change-tables';
import { SETTINGS_ROW } from '../../model/user';
import { createMemoryModel, makeExerciseSet, makeSettings, TEST_ID } from '../../testing';
import { mergeRowChange, ROW_EXISTS, type StoredRow } from './merge-row-change';
import { ROW_CHANGE_OP, type RowWrite } from './row-change';

// A stored row, the changes written to it in order and the row that must result, written by hand from
// the rule.

const settings: StoredRow = makeSettings();
const storedSet = (fields: Partial<ExerciseSet>): StoredRow => makeExerciseSet(fields);

const update = (patch: object): RowWrite => ({
  table: TABLE_NAME.UserSettings,
  op: ROW_CHANGE_OP.Update,
  id: SETTINGS_ROW.Phone,
  patch,
});
const upsertSet = (fields: Partial<ExerciseSet>): RowWrite => ({
  table: TABLE_NAME.ExerciseSets,
  op: ROW_CHANGE_OP.Upsert,
  id: TEST_ID.ExerciseSet,
  row: makeExerciseSet(fields),
});
const insertSet = (fields: Partial<ExerciseSet>): RowWrite => ({
  table: TABLE_NAME.ExerciseSets,
  op: ROW_CHANGE_OP.Insert,
  id: TEST_ID.ExerciseSet,
  row: makeExerciseSet(fields),
});
const deleteSet: RowWrite = {
  table: TABLE_NAME.ExerciseSets,
  op: ROW_CHANGE_OP.Delete,
  id: TEST_ID.ExerciseSet,
};

type MergeCase = readonly [
  name: string,
  start: StoredRow | undefined,
  changes: readonly RowWrite[],
  expected: StoredRow | undefined,
];

const CASES: readonly MergeCase[] = [
  [
    'an update writes its fields and leaves the others',
    settings,
    [update({ theme: 'night' })],
    { theme: 'night', defaultRestSec: 90 },
  ],
  ['an update of a missing row writes nothing', undefined, [update({ theme: 'night' })], undefined],
  [
    'of two updates the later one wins per field',
    settings,
    [update({ theme: 'night', weightUnit: 'lb' }), update({ theme: 'clay' })],
    { theme: 'clay', weightUnit: 'lb', distanceUnit: 'km' },
  ],
  [
    'an upsert of a missing row makes it',
    undefined,
    [upsertSet({ weight: 102.5, weightUnit: 'kg', reps: 5 })],
    { weight: 102.5, weightUnit: 'kg', reps: 5 },
  ],
  [
    'an upsert writes every field, an empty one too',
    storedSet({ reps: 5, position: 2 }),
    [upsertSet({ timeSec: 60 })],
    { reps: null, position: 0, timeSec: 60 },
  ],
  ['a new row is there', undefined, [insertSet({ reps: 5 })], { reps: 5 }],
  ['a delete removes the row', storedSet({}), [deleteSet], undefined],
  ['a delete of a missing row does nothing', undefined, [deleteSet], undefined],
  ['a row made and deleted at once is not there', undefined, [upsertSet({}), deleteSet], undefined],
];

describe('mergeRowChange', () => {
  it.each(CASES)('%s', (_name, start, changes, expected) => {
    const row = changes.reduce<StoredRow | undefined>(
      (current, change) => mergeRowChange(current, change),
      start,
    );
    if (expected === undefined) expect(row).toBeUndefined();
    else expect(row).toMatchObject(expected);
  });

  it('never puts a new row in the place of another', () => {
    expect(() => mergeRowChange(storedSet({ reps: 5 }), insertSet({}))).toThrow(ROW_EXISTS);
  });

  it('is the rule the memory model commits with', () => {
    const model = createMemoryModel({ [TABLE_NAME.UserSettings]: [makeSettings()] });
    model.commit([update({ restTimerEnabled: false })]);
    expect(model.getSettings()).toMatchObject({
      restTimerEnabled: false,
      defaultRestSec: 90,
    });
  });
});
