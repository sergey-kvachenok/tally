import { COMMAND_KIND, COMMAND_SOURCE } from '@tally/shared/commands';
import type { MemorySeed } from '@tally/shared/testing';
import {
  addExercisePayload,
  makeCardSet,
  makeSet,
  makeUserExercise,
  makeWorkout,
  makeWorkoutExercise,
  testIsoAt,
  testUuid,
} from '@tally/shared/testing';

import type { LocalDb } from '@/lib/db/local-db';
import { seedChanges } from '@/lib/db/testing/seed';
import { openMigratedNodeDb } from '@/lib/db/testing/node-local-db';
import { writeRowChanges } from '@/lib/db/write-row-changes';
import type { AppStore } from '@/lib/store/app-store';
import { createDispatchGroup } from '@/lib/store/dispatch-group';
import { createHarness, type Harness, startWorkoutInput } from '@/lib/store/testing/harness';

import { createWorkoutActions, type WorkoutActions } from '../actions/workout-actions';

// Tests only: a running workout over node:sqlite with `cards` weight × reps cards of `sets`
// rows (the last card timed when `timed`), and `history` finished workouts of the same
// exercises (the placeholders' source). Ids: exercise 6000+i, card 7000+i, set 8000+i*20+n.

export type WorkoutFixture = {
  readonly h: Harness;
  readonly actions: WorkoutActions;
  readonly played: string[];
  readonly cardId: (i: number) => string;
  readonly setId: (i: number, n: number) => string;
};

type Size = {
  readonly cards?: number;
  readonly sets?: number;
  readonly history?: number;
  readonly timed?: boolean;
  /** Cards whose exercises the history holds (default: all). */
  readonly historyCards?: number;
};

const exerciseId = (i: number) => testUuid(6000 + i);
const HISTORY_BASE = 100000;

const historySeed = (cards: number, workouts: number): MemorySeed => {
  const rows = Array.from({ length: workouts }, (_, w) => {
    const id = testUuid(HISTORY_BASE + w * 100);
    const at = testIsoAt(-100000 - w * 3600);
    const workout = makeWorkout({ id, startedAt: at, finishedAt: at, finishKind: 'manual' });
    const exercises = Array.from({ length: cards }, (_, i) =>
      makeWorkoutExercise({
        id: testUuid(HISTORY_BASE + w * 100 + 1 + i),
        workoutId: id,
        exerciseId: exerciseId(i),
        position: i,
      }),
    );
    const sets = exercises.flatMap((card, i) =>
      [1, 2, 3].map((n) =>
        makeSet({
          id: testUuid(HISTORY_BASE * 10 + w * 1000 + i * 10 + n),
          workoutExerciseId: card.id,
          setNo: n,
          status: 'done',
          weightKg: 100,
          reps: 10,
        }),
      ),
    );
    return { workout, exercises, sets };
  });
  return {
    workouts: rows.map((r) => r.workout),
    workout_exercises: rows.flatMap((r) => r.exercises),
    sets: rows.flatMap((r) => r.sets),
  };
};

export const createWorkoutFixture = (
  size: Size = {},
  db: LocalDb = openMigratedNodeDb(),
  store?: AppStore,
): WorkoutFixture => {
  const { cards = 2, sets = 3, history = 1, timed = false } = size;
  const historyCards = Math.min(size.historyCards ?? cards, cards);
  const h = createHarness(db, store);
  const library = Array.from({ length: cards }, (_, i) =>
    makeUserExercise({
      id: exerciseId(i),
      name: `Exercise ${String(i)}`,
      type: timed && i === cards - 1 ? 'time' : 'weight_reps',
    }),
  );
  writeRowChanges(
    h.db,
    seedChanges({ user_exercises: library, ...historySeed(historyCards, history) }),
  );
  const start = h.dispatch(startWorkoutInput());
  if (!start.ok) throw new Error('expected a running workout');
  const workoutId = (start.command.payload as { workoutId: string }).workoutId;
  const cardId = (i: number) => testUuid(7000 + i);
  const setId = (i: number, n: number) => testUuid(8000 + i * 20 + n);
  for (let i = 0; i < cards; i += 1) {
    const rows = Array.from({ length: sets }, (_, n) =>
      makeCardSet({ id: setId(i, n), setNo: n + 1, plannedWeightKg: null, plannedReps: null }),
    );
    const payload = addExercisePayload(cardId(i), i, {
      workoutId,
      exerciseId: exerciseId(i),
      sets: rows,
    });
    h.dispatch({ kind: COMMAND_KIND.AddExercise, source: COMMAND_SOURCE.Ui, payload });
  }
  h.toasts.setState({ current: null });
  const played: string[] = [];
  const actions = createWorkoutActions({
    dispatch: h.dispatch,
    group: createDispatchGroup(h.dispatch, h.toasts, h.gesture),
    getState: h.store.getState,
    haptic: (kind) => played.push(kind),
    gesture: h.gesture,
  });
  return { h, actions, played, cardId, setId };
};
