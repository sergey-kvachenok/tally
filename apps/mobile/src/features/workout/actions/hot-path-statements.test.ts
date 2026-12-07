import { describe, expect, it } from 'vitest';

import { SLOW_TEST_TIMEOUT_MS } from '@/testing/test-timeouts';

import { HOT_PATH_OPS, hotPath, type HotPathSize, isCounting } from '../testing/hot-path-ops';

// The hot path's statements (state-model.md): every operation reads only what it changed,
// never history, and runs the same statements whatever the cards, history and outbox. The
// exact statements per operation are pinned by a snapshot. Reorder and Remove still rewrite
// every card's dense position until part 2: their statements stay constant (one multi-row
// upsert), the rows they write grow with the cards.

/** Statements by "op table" of each operation, run in order on one fixture. */
const statementsOf = (size: HotPathSize) => {
  const { db, ops } = hotPath(size);
  if (!isCounting(db)) throw new Error('expected a counting database');
  const counted: Record<
    string,
    { readonly byOp: Record<string, number>; readonly history: number }
  > = {};
  for (const op of HOT_PATH_OPS) {
    db.reset();
    ops[op]();
    counted[op] = { byOp: { ...db.byOp() }, history: db.historyReads() };
  }
  return counted;
};

describe('hot path: statements', () => {
  const base = statementsOf({ cards: 5, history: 10, outbox: 0 });

  it('reads no history and no tap touches the database', () => {
    for (const op of HOT_PATH_OPS) expect(base[op]?.history, op).toBe(0);
    expect(base.tap?.byOp).toEqual({});
  });

  // Counts statements, not time: building the 30k-row fixture alone can pass 5 s on a busy
  // machine.
  it(
    'runs the same statements with 20 and 40 cards, 1000 workouts of history, 30k outbox rows',
    { timeout: SLOW_TEST_TIMEOUT_MS },
    () => {
      for (const size of [
        { cards: 20, history: 10, outbox: 0 },
        { cards: 40, history: 1000, outbox: 30_000 },
      ]) {
        expect(statementsOf(size)).toEqual(base);
      }
    },
  );

  it('pins the statements of every operation', () => {
    expect(base).toMatchSnapshot();
  });
});
