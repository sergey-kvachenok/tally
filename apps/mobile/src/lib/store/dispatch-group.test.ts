import { COMMAND_KIND, COMMAND_SOURCE } from '@tally/shared/commands';
import { MESSAGE_KEY } from '@tally/shared/i18n';
import { SET_STATUS } from '@tally/shared/model';
import { addExercisePayload, makeCardSet, makeUserExercise, testUuid } from '@tally/shared/testing';
import { describe, expect, it } from 'vitest';

import { seedChanges } from '../db/testing/seed';
import { writeRowChanges } from '../db/write-row-changes';
import { createDispatchGroup } from './dispatch-group';
import { createHarness, startWorkoutInput } from './testing/harness';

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
  return { h, workoutId, group: createDispatchGroup(h.dispatch, h.toasts) };
};

const statuses = (h: ReturnType<typeof running>['h']) =>
  h.store.getState().setsByCard[OLD]?.map((set) => set.status);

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
    expect(h.store.getState().exercises.map((card) => card.id)).toEqual([OLD]);
    expect(statuses(h)).toEqual([SET_STATUS.Pending, SET_STATUS.Pending]);
  });

  it('stops at the first refusal and keeps the applied ones undoable', () => {
    const { h, workoutId, group } = running();
    const results = group(
      [
        { kind: K.AddExercise, source: ui, payload: addExercisePayload(NEW, 1, { workoutId }) },
        { kind: K.MarkSetsNotDone, source: ui, payload: { workoutExerciseId: NEW, setIds: [S1] } },
        { kind: K.RemoveExercise, source: ui, payload: { workoutExerciseId: OLD } },
      ],
      { key: MESSAGE_KEY.ToastReplaceExercise },
    );
    expect(results.map((r) => r.ok)).toEqual([true, false]);
    const toast = h.toasts.getState().current;
    expect(toast?.kind === 'undo' && toast.inverses.map((i) => i.kind)).toEqual([K.RemoveExercise]);
  });
});
