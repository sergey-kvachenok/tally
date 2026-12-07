import { COMMAND_KIND, COMMAND_SOURCE } from '@tally/shared/commands';
import { MESSAGE_KEY } from '@tally/shared/i18n';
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
import { describe, expect, it } from 'vitest';

import { seedChanges } from '@/lib/db/testing/seed';
import { writeRowChanges } from '@/lib/db/write-row-changes';
import { createDispatchGroup } from '@/lib/store/dispatch-group';
import { createHarness, startWorkoutInput } from '@/lib/store/testing/harness';

import { activeRowNow } from './active-row';
import { ROW_FIELD } from './row-actions';
import { createWorkoutActions } from './workout-actions';

const K = COMMAND_KIND;
const [BENCH, PLANK] = [testUuid(61), testUuid(62)];
const [A, B] = [testUuid(21), testUuid(22)];
const OLD_W = testUuid(11);

/** A running workout with cards A (bench, 3 sets) and B (plank, timed, 2 sets); bench history. */
const running = () => {
  const h = createHarness();
  writeRowChanges(
    h.db,
    seedChanges({
      user_exercises: [
        makeUserExercise({ id: BENCH, name: 'Bench' }),
        makeUserExercise({ id: PLANK, name: 'Plank', type: 'time' }),
      ],
      workouts: [
        makeWorkout({
          id: OLD_W,
          startedAt: testIsoAt(-9000),
          finishedAt: testIsoAt(-8000),
          finishKind: 'manual',
        }),
      ],
      workout_exercises: [
        makeWorkoutExercise({ id: testUuid(31), workoutId: OLD_W, exerciseId: BENCH }),
      ],
      sets: [1, 2, 3].map((n) =>
        makeSet({
          id: testUuid(40 + n),
          workoutExerciseId: testUuid(31),
          setNo: n,
          status: 'done',
          weightKg: 100,
          reps: 10,
        }),
      ),
    }),
  );
  const start = h.dispatch(startWorkoutInput());
  if (!start.ok) throw new Error('expected a running workout');
  const workoutId = (start.command.payload as { workoutId: string }).workoutId;
  const sets = (card: string, n: number) =>
    Array.from({ length: n }, (_, i) =>
      makeCardSet({
        id: testUuid(card === A ? 100 + i : 200 + i),
        setNo: i + 1,
        plannedWeightKg: null,
        plannedReps: null,
      }),
    );
  h.dispatch({
    kind: K.AddExercise,
    source: COMMAND_SOURCE.Ui,
    payload: addExercisePayload(A, 0, { workoutId, exerciseId: BENCH, sets: sets(A, 3) }),
  });
  h.dispatch({
    kind: K.AddExercise,
    source: COMMAND_SOURCE.Ui,
    payload: addExercisePayload(B, 1, { workoutId, exerciseId: PLANK, sets: sets(B, 2) }),
  });
  const played: string[] = [];
  const actions = createWorkoutActions({
    dispatch: h.dispatch,
    group: createDispatchGroup(h.dispatch, h.toasts),
    getState: h.store.getState,
    haptic: (kind) => played.push(kind),
  });
  return { h, actions, played };
};

const setsOf = (h: ReturnType<typeof running>['h'], card: string) =>
  h.store.getState().setsByCard[card] ?? [];

describe('workout gestures over dispatch', () => {
  it('"✓" on an empty row records last time as the fact in one touch and moves on', () => {
    const { h, actions, played } = running();
    expect(actions.check()?.ok).toBe(true);
    expect(setsOf(h, A)[0]).toMatchObject({
      status: 'done',
      weightKg: 100,
      reps: 10,
      inputUnit: 'kg',
    });
    expect(activeRowNow(h.store.getState())?.set.id).toBe(testUuid(101));
    expect(played).toContain('medium');
  });

  it('the first ± starts from the placeholder; a typed comma value goes through SetDraft', () => {
    const { h, actions } = running();
    actions.step(ROW_FIELD.Weight, 1);
    expect(h.store.getState().draft).toMatchObject({ weightKg: 102.5, inputValue: 102.5 });
    actions.type(ROW_FIELD.Reps, 8);
    actions.check();
    expect(setsOf(h, A)[0]).toMatchObject({ weightKg: 102.5, reps: 8 });
    expect(activeRowNow(h.store.getState())?.placeholder).toMatchObject({
      weightKg: 102.5,
      reps: 8,
    });
  });

  it('the first work "✓" in a later card lifts it and names it in the toast', () => {
    const { h, actions } = running();
    actions.activate({ cardId: B, setId: testUuid(200) });
    actions.check();
    actions.check();
    expect(h.store.getState().exercises.map((c) => c.id)).toEqual([B, A]);
    const toast = h.toasts.getState().current;
    expect(toast?.message).toMatchObject({ key: MESSAGE_KEY.ToastReorderExerciseAutoNamed });
    expect(setsOf(h, B)[0]).toMatchObject({ status: 'done' });
    expect(setsOf(h, B)[0]?.seconds).toBeGreaterThanOrEqual(1);
  });

  it('a timed set: the first "✓" starts the stopwatch, the second records the time', () => {
    const { h, actions } = running();
    actions.activate({ cardId: B, setId: testUuid(200) });
    actions.check();
    expect(setsOf(h, B)[0]).toMatchObject({ status: 'pending' });
    expect(setsOf(h, B)[0]?.startedAt).not.toBeNull();
    actions.check();
    expect(setsOf(h, B)[0]?.status).toBe('done');
  });

  it('light, short sets before the heaviest become warm-ups automatically', () => {
    const { h, actions } = running();
    actions.type(ROW_FIELD.Weight, 60);
    actions.type(ROW_FIELD.Reps, 5);
    actions.check();
    actions.check();
    expect(setsOf(h, A).map((s) => [s.weightKg, s.setType])).toEqual([
      [60, 'work'],
      [60, 'work'],
      [null, 'work'],
    ]);
    actions.type(ROW_FIELD.Weight, 100);
    actions.type(ROW_FIELD.Reps, 8);
    actions.check();
    expect(setsOf(h, A).map((s) => s.setType)).toEqual(['warmup', 'warmup', 'work']);
  });

  it('moving to another card marks the pending rows left behind as not done', () => {
    const { h, actions } = running();
    actions.check();
    actions.activate({ cardId: B, setId: testUuid(200) });
    expect(setsOf(h, A).map((s) => s.status)).toEqual(['done', 'not_done', 'not_done']);
  });

  it('"Replace" on a card with done sets keeps them and offers one undo of both commands', () => {
    const { h, actions } = running();
    actions.check();
    const card = { card: h.store.getState().exercises[0]!, unit: 'kg' } as Parameters<
      typeof actions.replace
    >[0];
    const results = actions.replace(card, { kind: 'create', name: 'Dips' });
    expect(results.map((r) => r.ok)).toEqual([true, true]);
    const cards = h.store.getState().exercises;
    expect(cards.map((c) => c.id)[0]).toBe(A);
    expect(cards).toHaveLength(3);
    expect(setsOf(h, A).map((s) => s.status)).toEqual(['done', 'not_done', 'not_done']);
    const toast = h.toasts.getState().current;
    expect(toast?.kind === 'undo' && toast.inverses.map((i) => i.kind)).toEqual([
      K.MarkSetsPending,
      K.RemoveExercise,
    ]);
  });

  it('a note is added, edited and deleted from the same text field', () => {
    const { h, actions } = running();
    actions.saveNote(A, 'Seat 4');
    actions.saveNote(A, 'Seat 5');
    expect(h.store.getState().notes.map((n) => n.text)).toEqual(['Seat 5']);
    actions.saveNote(A, '  ');
    expect(h.store.getState().notes).toEqual([]);
  });
});
