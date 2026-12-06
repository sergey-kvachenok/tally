import { describe, expect, it } from 'vitest';

import { createMemoryModel, makeSet, TEST_ID, testIsoAt } from '../../testing';
import { mergeRowChange } from './merge-row-change';

const NEWER = testIsoAt(100);
const OLDER = testIsoAt(50);
const row = makeSet({ reps: 10, weightKg: 100, clientTs: NEWER, updatedAt: NEWER });

describe('mergeRowChange (last write wins)', () => {
  it('an older update writes only its fields and never rolls the clock back', () => {
    const next = mergeRowChange(row, {
      table: 'sets',
      op: 'update',
      id: TEST_ID.Set,
      patch: { reps: 8 },
      clientTs: OLDER,
    });
    expect(next).toMatchObject({ reps: 8, weightKg: 100, clientTs: NEWER, updatedAt: NEWER });
  });

  it('a newer update moves the clock forward', () => {
    const later = testIsoAt(200);
    const next = mergeRowChange(row, {
      table: 'sets',
      op: 'update',
      id: TEST_ID.Set,
      patch: { weightKg: 105 },
      clientTs: later,
    });
    expect(next).toMatchObject({ weightKg: 105, reps: 10, clientTs: later });
  });

  it('an update of a missing row changes nothing; delete removes the row', () => {
    const update = {
      table: 'sets',
      op: 'update',
      id: TEST_ID.Set,
      patch: { reps: 1 },
      clientTs: OLDER,
    } as const;
    expect(mergeRowChange(undefined, update)).toBeUndefined();
    expect(
      mergeRowChange(row, { table: 'sets', op: 'delete', id: TEST_ID.Set, clientTs: OLDER }),
    ).toBeUndefined();
  });

  it('an upsert over an existing row keeps its createdAt', () => {
    const next = mergeRowChange(row, {
      table: 'sets',
      op: 'upsert',
      id: TEST_ID.Set,
      row: makeSet({ createdAt: testIsoAt(999), reps: 3 }),
      clientTs: OLDER,
    });
    expect(next).toMatchObject({ reps: 3, createdAt: row.createdAt, clientTs: NEWER });
  });

  it('the memory model commits with the same rule', () => {
    const model = createMemoryModel({ sets: [row] });
    model.commit([
      { table: 'sets', op: 'update', id: TEST_ID.Set, patch: { reps: 8 }, clientTs: OLDER },
    ]);
    expect(model.getSet(TEST_ID.Set)).toMatchObject({ reps: 8, weightKg: 100, clientTs: NEWER });
  });
});
