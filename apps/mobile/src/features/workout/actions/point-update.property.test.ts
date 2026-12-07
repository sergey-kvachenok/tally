import { COMMAND_SOURCE } from '@tally/shared/commands';
import { TEST_ID } from '@tally/shared/testing';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import { createSqliteReadModel } from '@/lib/db/sqlite-read-model';
import { type AppState, EMPTY_PROJECTION, type WorkoutProjection } from '@/lib/store/app-state';
import { runInverses } from '@/lib/store/dispatch-group';
import { projectModel } from '@/lib/store/project-model';
import { SLOW_TEST_TIMEOUT_MS } from '@/testing/test-timeouts';

import { createWorkoutFixture, type WorkoutFixture } from '../testing/workout-fixture';
import { ROW_FIELD } from './row-values';

// Point updates equal the full projection (state-model.md): after every step of a random
// sequence of gestures, inverses and undos, the store patched by applyTouched is the store a
// full projection from scratch would build (empty set lists normalized away).

const OPS = 15;

type Op = readonly [op: number, a: number, b: number];

const pick = <T>(list: readonly T[], i: number): T | undefined =>
  list[i % Math.max(list.length, 1)];

const step = (f: WorkoutFixture, [op, a, b]: Op): void => {
  const s = f.h.store.getState();
  const cardId = pick(s.cardIds, a) ?? '';
  const setId = pick(s.setIdsByCard[cardId] ?? [], b) ?? '';
  const act = f.actions;
  const steps: Record<number, () => unknown> = {
    0: () => act.activate({ cardId, setId }),
    1: () => act.setValue(ROW_FIELD.Reps, 1 + b),
    2: () => act.check(),
    3: () => act.addSet(cardId),
    4: () => act.deleteSet(cardId, setId),
    5: () => act.toggleWarmup(cardId, setId),
    6: () => act.setRpe(cardId, setId, 1 + (b % 10)),
    7: () => act.skip(cardId),
    8: () => act.unskip(cardId),
    9: () => act.remove(cardId),
    10: () => act.replace(cardId, { kind: 'create', name: `New ${String(a)}` }),
    11: () => act.reorder([...s.cardIds].reverse()),
    12: () => act.addExercise({ kind: 'create', name: `Added ${String(b)}` }),
    13: () => act.saveNote(b % 2 === 0 ? cardId : null, b % 3 === 0 ? '' : `note ${String(b)}`),
    14: () => {
      const toast = f.h.toasts.getState().current;
      if (toast?.kind === 'undo')
        runInverses(f.h.dispatch, toast.inverses, COMMAND_SOURCE.Ui, f.h.gesture);
    },
  };
  steps[op]?.();
};

/** The projection part of the state with empty set lists dropped (both sides agree on them). */
const normalized = (state: WorkoutProjection | AppState): WorkoutProjection => {
  const setIdsByCard = Object.fromEntries(
    Object.entries(state.setIdsByCard).filter(([, ids]) => ids.length > 0),
  );
  const { workout, cardsById, cardIds, setsById, notesById, draft, settings, exerciseInfo } = state;
  return {
    workout,
    cardsById,
    cardIds,
    setsById,
    setIdsByCard,
    notesById,
    draft,
    settings,
    exerciseInfo,
  };
};

const fullProjection = (f: WorkoutFixture): WorkoutProjection =>
  projectModel(createSqliteReadModel(f.h.db, TEST_ID.User), EMPTY_PROJECTION);

describe('point updates equal the full projection', () => {
  it(
    'after every step of random gestures, inverses and undos',
    { timeout: SLOW_TEST_TIMEOUT_MS },
    () => {
      const op = fc.tuple(fc.nat(OPS - 1), fc.nat(40), fc.nat(40));
      fc.assert(
        fc.property(fc.array(op, { minLength: 1, maxLength: 30 }), (ops) => {
          const f = createWorkoutFixture({ cards: 3, sets: 3, history: 2 });
          for (const o of ops) {
            step(f, o);
            expect(normalized(f.h.store.getState())).toEqual(normalized(fullProjection(f)));
          }
        }),
        { numRuns: 60 },
      );
    },
  );
});
