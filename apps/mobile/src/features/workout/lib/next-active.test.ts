import { makeSet, makeWorkoutExercise, testUuid } from '@tally/shared/testing';
import { describe, expect, it } from 'vitest';

import { nextActiveRow } from './next-active';

const [A, B] = [testUuid(21), testUuid(22)];
const feed = [makeWorkoutExercise({ id: A }), makeWorkoutExercise({ id: B, position: 1 })];
const set = (card: string, n: number, status: 'pending' | 'done' = 'pending') =>
  makeSet({
    id: testUuid(card === A ? 100 + n : 200 + n),
    workoutExerciseId: card,
    setNo: n,
    status,
  });

describe('nextActiveRow', () => {
  it('goes to the next pending row of the card', () => {
    const sets = { [A]: [set(A, 1, 'done'), set(A, 2)], [B]: [set(B, 1)] };
    expect(nextActiveRow(feed, sets, { cardId: A, setId: testUuid(101) })).toEqual({
      cardId: A,
      setId: testUuid(102),
    });
  });

  it('then to the first pending row of the next card, never back', () => {
    const sets = { [A]: [set(A, 1), set(A, 2, 'done')], [B]: [set(B, 1, 'done'), set(B, 2)] };
    expect(nextActiveRow(feed, sets, { cardId: A, setId: testUuid(102) })).toEqual({
      cardId: B,
      setId: testUuid(202),
    });
    expect(nextActiveRow(feed, sets, { cardId: B, setId: testUuid(202) })).toBeNull();
  });
});
