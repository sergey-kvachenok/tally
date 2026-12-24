import { describe, expect, it } from 'vitest';

import { newSet } from '../exercise/set-editor';
import { makeWorkoutExercise, TEST_NOW, testIsoAt, testUuid } from '../testing';
import { isCardDone, isFilled, withUnits } from './card-sets';
import { startSets } from './entry';
import { begunCard, nextTurn, openingCard, openingSet, type TurnCard, turnNow } from './turns';

/** Cards of sets that are done (a time) or not: «1.0» is the first set of the second. */
const cardsOf = (...sets: (string | null)[][]): TurnCard[] =>
  sets.map((doneAt, card) => ({
    id: `card${String(card)}`,
    sets: doneAt.map((done, at) => ({ id: `${String(card)}.${String(at)}`, doneAt: done })),
  }));
const D = TEST_NOW;

describe('whose turn it is', () => {
  it.each([
    ['the next set of the exercise', cardsOf([D, null, null], [null]), '0.0', '0.1'],
    ['then the first of the next exercise', cardsOf([D, D], [null, null]), '0.1', '1.0'],
    ['passing by what is done', cardsOf([D, D], [D, null]), '0.1', '1.1'],
    ['then the earlier exercises', cardsOf([D, null], [D]), '1.0', '0.1'],
    ['and an earlier set of the exercise', cardsOf([null, D]), '0.1', '0.0'],
    ['none when all is done', cardsOf([D], [D]), '1.0', null],
  ])('%s', (_name, cards, done, next) => {
    expect(nextTurn(cards, done)?.setId ?? null).toBe(next);
  });

  it('is after the set done last when the workout is opened again', () => {
    const cards = cardsOf([null, null], [testIsoAt(5), testIsoAt(9), null], [testIsoAt(7), null]);
    expect(turnNow(cards)).toEqual({ cardId: 'card1', setId: '1.2' });
    expect(turnNow(cardsOf([null], [null]))).toEqual({ cardId: 'card0', setId: '0.0' });
    expect(turnNow([])).toBeNull();
  });

  it('opens at the card of the turn, and with every set done at the one done last', () => {
    expect(openingCard(cardsOf([testIsoAt(5)], [null]))).toBe('card1');
    expect(openingCard(cardsOf([testIsoAt(5)], [testIsoAt(9)], [testIsoAt(7)]))).toBe('card1');
    expect(openingCard([])).toBeNull();
  });

  it('opens a card at its first set that is not done', () => {
    const [begun, done] = cardsOf([D, null, null], [D]);
    expect(openingSet(begun?.sets ?? [])).toBe('0.1');
    expect(openingSet(done?.sets ?? [])).toBeNull();
  });
});

describe('the exercise to be reminded of', () => {
  it('is another one, begun and not finished', () => {
    const cards = cardsOf([null], [D, D], [D, null], [null]);
    expect(begunCard(cards, 'card3')).toBe('card2');
    expect(begunCard(cards, 'card2')).toBeNull();
  });
});

describe('the sets of a card', () => {
  const card = makeWorkoutExercise({ weightUnit: 'lb' });
  const numbers = { weight: 0, distance: null, reps: 5, timeSec: null };

  it('have what the exercise records, a 0 too', () => {
    expect(isFilled(card, numbers)).toBe(true);
    expect(isFilled(card, { ...numbers, weight: null })).toBe(false);
    expect(isFilled({ ...card, type: 'cardio', recordsDistance: true }, numbers)).toBe(false);
  });

  it('are in the units of the card', () => {
    expect(withUnits(card, numbers)).toEqual({
      weight: 0,
      weightUnit: 'lb',
      distance: null,
      distanceUnit: null,
      reps: 5,
      timeSec: null,
    });
  });

  it('are all done, and there is one', () => {
    expect(isCardDone([{ doneAt: D }])).toBe(true);
    expect(isCardDone([{ doneAt: D }, { doneAt: null }])).toBe(false);
    expect(isCardDone([])).toBe(false);
  });
});

describe('what a card starts with', () => {
  const ids = () => {
    let next = 0;
    return () => testUuid(++next);
  };
  it('is the sets of the library under new ids, and one empty set without any', () => {
    const library = [
      { ...newSet(testUuid(70)), weight: 60, weightUnit: 'kg' as const, reps: 8 },
      { ...newSet(testUuid(71)), isCustomized: true },
    ];
    const empty = {
      weight: null,
      weightUnit: null,
      distance: null,
      distanceUnit: null,
      reps: null,
      timeSec: null,
    };
    expect(startSets({ library }, ids())).toEqual([
      { ...empty, id: testUuid(1), weight: 60, weightUnit: 'kg', reps: 8 },
      { ...empty, id: testUuid(2) },
    ]);
    expect(startSets({ library: [] }, ids())).toEqual([{ ...empty, id: testUuid(1) }]);
  });
});
