import { makeSet, makeWorkoutExercise, testUuid } from '@tally/shared/testing';
import { describe, expect, it } from 'vitest';

import { orderAfterFirstCheck } from './auto-reorder';

const [A, B, C, D] = [testUuid(21), testUuid(22), testUuid(23), testUuid(24)];
const cards = [A, B, C, D].map((id, position) => makeWorkoutExercise({ id, position }));
const doneIn = (card: string, setType: 'work' | 'warmup' = 'work') => [
  makeSet({ id: testUuid(300), workoutExerciseId: card, status: 'done', setType }),
];

describe('orderAfterFirstCheck', () => {
  it('lifts the card right after the last card with done sets', () => {
    expect(orderAfterFirstCheck(cards, { [A]: doneIn(A) }, D)).toEqual([A, D, B, C]);
    expect(orderAfterFirstCheck(cards, {}, C)).toEqual([C, A, B, D]);
  });

  it('leaves a card in place when it is already there or already has done work', () => {
    expect(orderAfterFirstCheck(cards, { [A]: doneIn(A) }, B)).toBeNull();
    expect(orderAfterFirstCheck(cards, { [C]: doneIn(C) }, C)).toBeNull();
    expect(orderAfterFirstCheck(cards, {}, A)).toBeNull();
  });

  it('a warm-up is not a first "✓" and never moves a card down', () => {
    expect(orderAfterFirstCheck(cards, { [D]: doneIn(D, 'warmup') }, D)).toEqual([D, A, B, C]);
    expect(orderAfterFirstCheck(cards, { [C]: doneIn(C) }, A)).toBeNull();
  });
});
