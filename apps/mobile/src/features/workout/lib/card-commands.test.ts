import { makeSet, makeWorkoutExercise, TEST_ID, testUuid } from '@tally/shared/testing';
import { describe, expect, it } from 'vitest';

import { replaceInputs } from './card-commands';

const card = makeWorkoutExercise({ position: 2 });
const set = (n: number, status: 'pending' | 'done', setType: 'work' | 'warmup' = 'work') =>
  makeSet({ id: testUuid(100 + n), setNo: n, status, setType });
let ids = 500;
const context = { newId: () => testUuid((ids += 1)), now: '2026-01-05T10:00:00.000Z' };
const build = <T>(payload: T | ((c: typeof context) => T)): T =>
  typeof payload === 'function' ? (payload as (c: typeof context) => T)(context) : payload;

describe('replaceInputs', () => {
  it('without done sets: one ReplaceExercise with as many fresh rows', () => {
    const inputs = replaceInputs(card, [set(1, 'pending'), set(2, 'pending')], testUuid(9), 'kg');
    expect(inputs.map((i) => i.kind)).toEqual(['ReplaceExercise']);
    const payload = build(inputs[0]!.payload) as { card: { sets: unknown[]; exerciseId: string } };
    expect(payload.card.exerciseId).toBe(testUuid(9));
    expect(payload.card.sets).toHaveLength(2);
  });

  it('with done work: a new card right after it and its pending rows marked not done', () => {
    const inputs = replaceInputs(
      card,
      [set(1, 'done'), set(2, 'pending'), set(3, 'pending')],
      testUuid(9),
      'kg',
    );
    expect(inputs.map((i) => i.kind)).toEqual(['AddExercise', 'MarkSetsNotDone']);
    const add = build(inputs[0]!.payload) as {
      position: number;
      sets: unknown[];
      replacedFromExerciseId: string;
    };
    expect(add).toMatchObject({ position: 3, replacedFromExerciseId: TEST_ID.Exercise });
    expect(add.sets).toHaveLength(2);
    expect(inputs[1]!.payload).toEqual({
      workoutExerciseId: TEST_ID.Card,
      setIds: [testUuid(102), testUuid(103)],
    });
  });

  it('a finished card gets only the new card after it, with one row', () => {
    const inputs = replaceInputs(card, [set(1, 'done')], testUuid(9), 'kg');
    expect(inputs.map((i) => i.kind)).toEqual(['AddExercise']);
    expect((build(inputs[0]!.payload) as { sets: unknown[] }).sets).toHaveLength(1);
  });

  it('a done warm-up alone already keeps the card (never replaced)', () => {
    const inputs = replaceInputs(
      card,
      [set(1, 'done', 'warmup'), set(2, 'pending')],
      testUuid(9),
      'kg',
    );
    expect(inputs.map((i) => i.kind)).toEqual(['AddExercise', 'MarkSetsNotDone']);
  });
});
