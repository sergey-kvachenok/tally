import { COMMAND_SOURCE } from '@tally/shared/commands';
import { UI_EVENT_KIND } from '@tally/shared/model';
import { describe, expect, it } from 'vitest';

import { countingDb } from '@/lib/db/testing/counting-db';
import { openMigratedNodeDb } from '@/lib/db/testing/node-local-db';

import { createWorkoutFixture } from '../testing/workout-fixture';
import { ROW_FIELD } from './row-values';

// The hot path (state-model.md): a command reads only what it changed, never history, and its
// statements and time do not grow with the number of cards or the size of history.

const setup = (cards: number, history: number) => {
  const db = countingDb(openMigratedNodeDb());
  const f = createWorkoutFixture({ cards, sets: 5, history }, db);
  db.reset();
  return { db, f };
};

const tap = (f: ReturnType<typeof setup>['f'], n: number) =>
  f.h.dispatch({
    kind: 'LogUiEvent',
    source: COMMAND_SOURCE.Ui,
    payload: ({ newId, now }) => ({
      eventId: newId(),
      kind: UI_EVENT_KIND.Tap,
      screen: 'workout',
      element: `b${String(n)}`,
      occurredAt: now,
    }),
  });

/** Statements of one SetDraft, one "✓", one EditSet and one tap. */
const statementsOf = (cards: number, history: number) => {
  const { db, f } = setup(cards, history);
  const measure = (fn: () => unknown) => {
    db.reset();
    fn();
    return { statements: db.statements(), history: db.historyReads() };
  };
  const draft = measure(() => f.actions.setValue(ROW_FIELD.Reps, 8));
  const check = measure(() => f.actions.check());
  f.actions.activate({ cardId: f.cardId(0), setId: f.setId(0, 0) });
  f.actions.setValue(ROW_FIELD.Reps, 9);
  const edit = measure(() => f.actions.check());
  const ui = measure(() => tap(f, 1));
  return { draft, check, edit, ui };
};

const timeOf = (cards: number, history: number, runs: number) => {
  const { f } = setup(cards, history);
  const avg = (fn: (i: number) => unknown) => {
    const start = performance.now();
    for (let i = 0; i < runs; i += 1) fn(i);
    return (performance.now() - start) / runs;
  };
  const draft = avg((i) => f.actions.setValue(ROW_FIELD.Reps, 5 + (i % 5)));
  const ui = avg((i) => tap(f, i));
  const check = avg(() => f.actions.check());
  return { draft, check, ui };
};

describe('hot path: statements', () => {
  it('SetDraft, "✓", EditSet and a tap read no history', () => {
    const counts = statementsOf(4, 50);
    for (const op of Object.values(counts)) expect(op.history).toBe(0);
  });

  it('statements per operation do not depend on cards or history', () => {
    const small = statementsOf(2, 0);
    const large = statementsOf(20, 200);
    expect(large).toEqual(small);
    console.info('statements per operation', JSON.stringify(large));
  });

  it('a tap writes its outbox row and reads nothing else', () => {
    expect(statementsOf(4, 10).ui.statements).toBeLessThanOrEqual(2);
  });
});

describe('hot path: time budget (20 × 5 cards)', () => {
  // Budgets with room for CI: SetDraft < 2 ms, "✓" < 5 ms, a tap < 1 ms on average.
  it(
    'stays within budget and does not grow with ten times the history',
    { timeout: 120_000 },
    () => {
      const none = timeOf(20, 100, 100);
      const big = timeOf(20, 1000, 100);
      expect(big.draft).toBeLessThan(2);
      expect(big.check).toBeLessThan(5);
      expect(big.ui).toBeLessThan(1);
      const slack = 0.5;
      expect(big.draft).toBeLessThanOrEqual(none.draft * 1.5 + slack);
      expect(big.check).toBeLessThanOrEqual(none.check * 1.5 + slack);
      console.info('hot path ms', JSON.stringify({ none, big }));
    },
  );
});
