import { COMMAND_KIND, COMMAND_SOURCE } from '@tally/shared/commands';
import { MESSAGE_KEY } from '@tally/shared/i18n';
import { SET_STATUS } from '@tally/shared/model';
import { addExercisePayload, makeCardSet, makeUserExercise, testUuid } from '@tally/shared/testing';
import { describe, expect, it } from 'vitest';

import { countPending } from '../db/outbox';
import { seedChanges } from '../db/testing/seed';
import { writeRowChanges } from '../db/write-row-changes';
import { createDispatchGroup, runInverses } from './dispatch-group';
import { createHarness, startWorkoutInput } from './testing/harness';
import { setsOf } from './views';

const K = COMMAND_KIND;
const ui = COMMAND_SOURCE.Ui;
const [OLD, NEW, S1, S2] = [testUuid(22), testUuid(23), testUuid(140), testUuid(141)];

const running = () => {
  const h = createHarness();
  writeRowChanges(h.db, seedChanges({ user_exercises: [makeUserExercise()] }));
  const start = h.dispatch(startWorkoutInput());
  if (!start.ok) throw new Error('expected a running workout');
  const workoutId = (start.command.payload as { workoutId: string }).workoutId;
  const sets = [makeCardSet({ id: S1, setNo: 1 }), makeCardSet({ id: S2, setNo: 2 })];
  h.dispatch({
    kind: K.AddExercise,
    source: ui,
    payload: addExercisePayload(OLD, 0, { workoutId, sets }),
  });
  return { h, workoutId, group: createDispatchGroup(h.dispatch, h.toasts, h.gesture) };
};

const statuses = (h: ReturnType<typeof running>['h']) =>
  setsOf(h.store.getState(), OLD).map((set) => set.status);

describe('dispatchGroup: one gesture, several commands, one "Undo"', () => {
  it('applies every command and offers one undo of all of them, newest first', () => {
    const { h, workoutId, group } = running();
    const results = group(
      [
        {
          kind: K.AddExercise,
          source: ui,
          payload: addExercisePayload(NEW, 1, { workoutId }),
        },
        {
          kind: K.MarkSetsNotDone,
          source: ui,
          payload: { workoutExerciseId: OLD, setIds: [S1, S2] },
        },
      ],
      { key: MESSAGE_KEY.ToastReplaceExercise },
    );
    expect(results.every((r) => r.ok)).toBe(true);
    expect(statuses(h)).toEqual([SET_STATUS.NotDone, SET_STATUS.NotDone]);
    const toast = h.toasts.getState().current;
    if (toast?.kind !== 'undo') throw new Error('expected one undo toast');
    expect(toast.message.key).toBe(MESSAGE_KEY.ToastReplaceExercise);
    expect(toast.inverses.map((inverse) => inverse.kind)).toEqual([
      K.MarkSetsPending,
      K.RemoveExercise,
    ]);
    for (const inverse of toast.inverses) {
      expect(h.dispatch({ ...inverse, source: ui }, { undoable: false }).ok).toBe(true);
    }
    expect(h.store.getState().cardIds).toEqual([OLD]);
    expect(statuses(h)).toEqual([SET_STATUS.Pending, SET_STATUS.Pending]);
  });

  it('a refusal rolls back the commands already applied and says the gesture failed', () => {
    const { h, workoutId, group } = running();
    const results = group(
      [
        { kind: K.AddExercise, source: ui, payload: addExercisePayload(NEW, 1, { workoutId }) },
        { kind: K.MarkSetsNotDone, source: ui, payload: { workoutExerciseId: NEW, setIds: [S1] } },
      ],
      { key: MESSAGE_KEY.ToastReplaceExercise },
    );
    expect(results.map((r) => r.ok)).toEqual([false, false]);
    expect(h.store.getState().cardIds).toEqual([OLD]);
    expect(h.toasts.getState().current).toMatchObject({
      kind: 'refusal',
      message: { key: MESSAGE_KEY.ToastGestureFailed },
    });
  });

  it('a refused inverse rolls the whole undo back (nothing half undone)', () => {
    const { h, workoutId } = running();
    const remove = { kind: K.RemoveExercise, payload: { workoutExerciseId: NEW } } as const;
    h.dispatch({
      kind: K.AddExercise,
      source: ui,
      payload: addExercisePayload(NEW, 1, { workoutId }),
    });
    const pending = countPending(h.db).normal;
    const gone = { kind: K.RemoveExercise, payload: { workoutExerciseId: testUuid(99) } } as const;
    expect(runInverses(h.dispatch, [remove, gone], ui, h.gesture)).toBe(false);
    expect(h.store.getState().cardIds).toEqual([OLD, NEW]);
    expect(countPending(h.db).normal).toBe(pending);
    expect(h.store.getState().sync.pendingNormal).toBe(pending);
  });

  it('a refusal leaves no command of the group in the outbox (no compensating pairs)', () => {
    const { h, workoutId, group } = running();
    const pending = countPending(h.db).normal;
    group(
      [
        { kind: K.AddExercise, source: ui, payload: addExercisePayload(NEW, 1, { workoutId }) },
        { kind: K.MarkSetsNotDone, source: ui, payload: { workoutExerciseId: NEW, setIds: [S1] } },
      ],
      { key: MESSAGE_KEY.ToastReplaceExercise },
    );
    expect(countPending(h.db).normal).toBe(pending);
    expect(h.store.getState().sync.pendingNormal).toBe(pending);
  });

  it('a command without an inverse rolls the group back with an error', () => {
    const { h, workoutId, group } = running();
    const results = group(
      [
        { kind: K.AddExercise, source: ui, payload: addExercisePayload(NEW, 1, { workoutId }) },
        { kind: K.DiscardWorkout, source: ui, payload: { workoutId } },
      ],
      { key: MESSAGE_KEY.ToastReplaceExercise },
    );
    expect(results.some((r) => r.ok)).toBe(false);
    expect(h.store.getState().cardIds).toEqual([OLD]);
    expect(h.toasts.getState().current).toMatchObject({ kind: 'refusal' });
  });
});
