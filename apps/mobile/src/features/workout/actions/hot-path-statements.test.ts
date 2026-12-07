import { describe, expect, it } from 'vitest';

import { SLOW_TEST_TIMEOUT_MS } from '@/testing/test-timeouts';

import {
  HOT_PATH_OPS,
  type HotPathOp,
  hotPath,
  type HotPathSize,
  isCounting,
} from '../testing/hot-path-ops';

// The hot path's statements (state-model.md): every operation stays under a ceiling per
// "op table", never reads history, and runs the same statements whatever the cards, sets,
// history and outbox. Reorder and Remove still rewrite every card's dense position until
// part 2: their statements stay constant (one multi-row upsert), the rows they write grow
// with the cards.

type Counted = { readonly byOp: Readonly<Record<string, number>>; readonly history: number };

/** The base fixture: 5 cards of 5 sets, so a loop over cards or sets runs 5 statements. */
const BASE: HotPathSize = { cards: 5, sets: 5, history: 10, outbox: 0 };

/**
 * Ceilings per operation and "op table" at BASE; a key not listed is 0. Each is the count
 * measured when it was set plus 2: a statement or two more passes, a loop over the cards or
 * the sets of a card (4 more at least) fails here even before the growth check below.
 */
const MAX_STATEMENTS: Readonly<Record<HotPathOp, Readonly<Record<string, number>>>> = {
  draft: {
    savepoint: 4,
    release: 4,
    'select workouts': 3,
    'select workout_exercises': 3,
    'select sets': 3,
    'select workout_drafts': 5,
    'insert workout_drafts': 3,
  },
  activate: {
    savepoint: 4,
    release: 4,
    'select workouts': 3,
    'select workout_exercises': 3,
    'select sets': 3,
    'select workout_drafts': 5,
    'insert workout_drafts': 3,
  },
  check: {
    savepoint: 7,
    release: 7,
    'select workouts': 4,
    'select workout_exercises': 4,
    'select sets': 6,
    'select workout_drafts': 8,
    'insert sets': 3,
    'insert workout_drafts': 3,
    'delete workout_drafts': 3,
    'insert outbox': 3,
  },
  checkLift: {
    savepoint: 13,
    release: 13,
    'select workouts': 7,
    'select workout_exercises': 10,
    'select sets': 8,
    'select workout_drafts': 14,
    'select user_exercises': 3,
    'insert sets': 3,
    'insert workout_exercises': 3,
    'insert workout_drafts': 5,
    'delete workout_drafts': 3,
    'insert outbox': 4,
  },
  edit: {
    savepoint: 11,
    release: 11,
    'select workouts': 6,
    'select workout_exercises': 6,
    'select sets': 8,
    'select workout_drafts': 14,
    'insert sets': 3,
    'insert workout_drafts': 5,
    'delete workout_drafts': 3,
    'insert outbox': 3,
  },
  tap: {},
  tapFlush: { savepoint: 4, release: 4, 'insert outbox': 3 },
  reorder: {
    savepoint: 4,
    release: 4,
    'select workouts': 3,
    'select workout_exercises': 5,
    'insert workout_exercises': 3,
    'insert outbox': 3,
  },
  remove: {
    savepoint: 4,
    release: 4,
    'select workouts': 3,
    'select workout_exercises': 6,
    'select sets': 5,
    'select notes': 3,
    'select workout_drafts': 3,
    'insert workout_exercises': 3,
    'delete workout_exercises': 3,
    'delete sets': 3,
    'insert outbox': 3,
  },
};

/** Statements by "op table" of each operation, run in order on one fixture. */
const statementsOf = (size: HotPathSize): Readonly<Record<HotPathOp, Counted>> => {
  const { db, ops } = hotPath(size);
  if (!isCounting(db)) throw new Error('expected a counting database');
  const counted: Partial<Record<HotPathOp, Counted>> = {};
  for (const op of HOT_PATH_OPS) {
    db.reset();
    ops[op]();
    counted[op] = { byOp: db.byOp(), history: db.historyReads() };
  }
  return counted as Record<HotPathOp, Counted>;
};

/** "op: key count > max" for every count over its ceiling (readable failures). */
const overCeilings = (counted: Readonly<Record<HotPathOp, Counted>>): readonly string[] =>
  HOT_PATH_OPS.flatMap((op) =>
    Object.entries(counted[op].byOp)
      .filter(([key, n]) => n > (MAX_STATEMENTS[op][key] ?? 0))
      .map(([key, n]) => `${op}: ${key} ${String(n)} > ${String(MAX_STATEMENTS[op][key] ?? 0)}`),
  );

describe('hot path: statements', () => {
  const base = statementsOf(BASE);

  it('every operation stays under its ceiling per table', () => {
    expect(overCeilings(base)).toEqual([]);
  });

  it('reads no history and no tap touches the database', () => {
    for (const op of HOT_PATH_OPS) expect(base[op].history, op).toBe(0);
    expect(base.tap.byOp).toEqual({});
  });

  // Equality, not ceilings: any statement that follows the cards, the sets of a card, the
  // history or the outbox changes a count here, whatever the headroom of the ceilings.
  it(
    'runs the same statements with more cards, sets, history and outbox rows',
    { timeout: SLOW_TEST_TIMEOUT_MS },
    () => {
      for (const size of [
        { ...BASE, cards: 20 },
        { ...BASE, sets: 10 },
        { cards: 40, sets: 5, history: 1000, outbox: 30_000 },
      ]) {
        expect(statementsOf(size), JSON.stringify(size)).toEqual(base);
      }
    },
  );
});
