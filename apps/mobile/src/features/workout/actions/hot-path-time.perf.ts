import { describe, expect, it } from 'vitest';

import { SLOW_TEST_TIMEOUT_MS } from '@/testing/test-timeouts';

import { type HotPathOp, hotPath, type HotPathSize } from '../testing/hot-path-ops';

// Manual measurement, not a gate (`pnpm --filter @tally/mobile perf`, run after a slice on an
// idle machine): wall-clock time depends on the machine's load. Medians of the hot path at
// 40 × 5 cards, 1000 workouts of history and 30k outbox rows stay under BUDGET_MS and grow at
// most RATIO from the same operation at 5 cards, 10 workouts and an empty outbox in the same
// run. The statements behind the time are gated by hot-path-statements.test.ts.

const RUNS = 60;
const TIMED: readonly HotPathOp[] = ['draft', 'check', 'tap'];
const BUDGET_MS: Readonly<Partial<Record<HotPathOp, number>>> = { draft: 2, check: 5, tap: 1 };
/** Allowed growth from the small to the large size, and noise floor in ms. */
const RATIO = 1.5;
const FLOOR_MS = 0.05;

const median = (values: number[]): number => values.sort((a, b) => a - b)[values.length >> 1] ?? 0;

const timesOf = (size: HotPathSize) => {
  const { ops } = hotPath({ ...size, sets: RUNS + 5, counting: false });
  const times: Partial<Record<HotPathOp, number>> = {};
  for (const op of TIMED) {
    const samples: number[] = [];
    for (let i = 0; i < RUNS; i += 1) {
      if (op === 'check') ops.draft();
      const start = performance.now();
      ops[op]();
      samples.push(performance.now() - start);
    }
    times[op] = median(samples);
  }
  return times;
};

describe('hot path: time', () => {
  it(
    'stays within budget and grows at most RATIO from the small to the large size',
    { timeout: SLOW_TEST_TIMEOUT_MS },
    () => {
      const small = timesOf({ cards: 5, history: 10, outbox: 0 });
      const large = timesOf({ cards: 40, history: 1000, outbox: 30_000 });
      process.stdout.write(`hot path ms (median) ${JSON.stringify({ small, large })}\n`);
      for (const op of TIMED) {
        expect(large[op], op).toBeLessThan(BUDGET_MS[op] ?? Infinity);
        expect(large[op], op).toBeLessThanOrEqual((small[op] ?? 0) * RATIO + FLOOR_MS);
      }
    },
  );
});
