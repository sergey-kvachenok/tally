import { describe, expect, it } from 'vitest';

import { SLOW_TEST_TIMEOUT_MS } from '@/testing/test-timeouts';

import {
  HOT_PATH_BASE,
  HOT_PATH_LARGE,
  HOT_PATH_OPS,
  type HotPathOp,
  hotPath,
  type HotPathSize,
  isCounting,
} from '../testing/hot-path-ops';

// The hot path's statements (state-model.md): every operation stays under a ceiling of total
// statements, never reads history, and runs the same statements whatever the cards, sets,
// history and outbox. Reorder and Remove still rewrite every card's dense position until
// part 2: their statements stay constant (one multi-row upsert), the rows they write grow
// with the cards.

type Counted = { readonly byOp: Readonly<Record<string, number>>; readonly history: number };

/** Statements an operation may gain over its measured total before the ceiling fails. */
const SLACK = 2;

/**
 * Ceiling of total statements per operation at HOT_PATH_BASE: the total measured there plus
 * SLACK. A loop that reads or writes 4 or more rows one by one in place of one statement adds
 * at least 3 and fails here (a reorder of the base rewrites 4 of its 5 cards); a smaller
 * loop fails only through the equality across GROWN_SIZES when it grows with them. A ceiling
 * is lowered whenever its measured total drops.
 */
const MAX_STATEMENTS_PER_OP: Readonly<Record<HotPathOp, number>> = {
  draft: 11 + SLACK,
  activate: 11 + SLACK,
  check: 28 + SLACK,
  checkLift: 62 + SLACK,
  edit: 50 + SLACK,
  tap: 0,
  tapFlush: 5 + SLACK,
  reorder: 10 + SLACK,
  remove: 18 + SLACK,
};

/** Sizes that must run exactly the statements of HOT_PATH_BASE. */
const GROWN_SIZES: readonly HotPathSize[] = [
  { ...HOT_PATH_BASE, cards: HOT_PATH_BASE.cards * 4 },
  { ...HOT_PATH_BASE, sets: HOT_PATH_BASE.sets * 2 },
  HOT_PATH_LARGE,
];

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

const totalOf = (c: Counted): number => Object.values(c.byOp).reduce((a, b) => a + b, 0);

describe('hot path: statements', () => {
  const base = statementsOf(HOT_PATH_BASE);

  it('every operation stays under its ceiling of total statements', () => {
    const over = HOT_PATH_OPS.flatMap((op) => {
      const [total, max] = [totalOf(base[op]), MAX_STATEMENTS_PER_OP[op]];
      return total > max ? [`${op}: ${String(total)} > ${String(max)}`] : [];
    });
    expect(over).toEqual([]);
  });

  it('reads no history and no tap touches the database', () => {
    for (const op of HOT_PATH_OPS) expect(base[op].history, op).toBe(0);
    expect(base.tap.byOp).toEqual({});
  });

  // Equality, not ceilings: any statement that follows the cards, the sets of a card, the
  // history or the outbox changes a count here, whatever the slack of the ceilings.
  it(
    'runs the same statements with more cards, sets, history and outbox rows',
    { timeout: SLOW_TEST_TIMEOUT_MS },
    () => {
      for (const size of GROWN_SIZES) {
        expect(statementsOf(size), JSON.stringify(size)).toEqual(base);
      }
    },
  );
});
