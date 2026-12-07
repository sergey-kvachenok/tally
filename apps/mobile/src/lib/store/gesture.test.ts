import { COMMAND_KIND, COMMAND_SOURCE } from '@tally/shared/commands';
import { addExercisePayload, makeUserExercise, testUuid } from '@tally/shared/testing';
import { describe, expect, it } from 'vitest';

import { countPending } from '../db/outbox';
import { seedChanges } from '../db/testing/seed';
import { writeRowChanges } from '../db/write-row-changes';
import { mergeToasts } from './gesture';
import { createHarness, startWorkoutInput } from './testing/harness';
import { TOAST_KIND } from './toast-store';

const K = COMMAND_KIND;
const ui = COMMAND_SOURCE.Ui;
const [A, B] = [testUuid(31), testUuid(32)];

const running = () => {
  const h = createHarness();
  writeRowChanges(h.db, seedChanges({ user_exercises: [makeUserExercise()] }));
  const start = h.dispatch(startWorkoutInput());
  if (!start.ok) throw new Error('expected a running workout');
  const workoutId = (start.command.payload as { workoutId: string }).workoutId;
  const add = (id: string, position: number) =>
    h.dispatch({
      kind: K.AddExercise,
      source: ui,
      payload: addExercisePayload(id, position, { workoutId }),
    });
  return { h, add };
};

describe('a gesture', () => {
  it('that throws after a dispatch rolls back SQLite, the store, the count and the toast', () => {
    const { h, add } = running();
    const toast = h.toasts.getState().current;
    const pending = countPending(h.db).normal;
    let notified = 0;
    h.store.subscribe(() => {
      notified += 1;
    });
    expect(() =>
      h.gesture(() => {
        add(A, 0);
        throw new Error('bug in the gesture');
      }),
    ).toThrow('bug in the gesture');
    expect(h.db.all('SELECT id FROM workout_exercises')).toEqual([]);
    expect(h.store.getState().cardIds).toEqual([]);
    expect(h.store.getState().sync.pendingNormal).toBe(pending);
    expect(countPending(h.db).normal).toBe(pending);
    expect(h.toasts.getState().current).toBe(toast);
    expect(notified).toBeLessThanOrEqual(1);
  });

  it("shows one toast whose Undo runs every command's inverse, newest first", () => {
    const { h, add } = running();
    h.gesture(() => {
      add(A, 0);
      h.gesture(() => add(B, 1));
    });
    const toast = h.toasts.getState().current;
    if (toast?.kind !== TOAST_KIND.Undo) throw new Error('expected one undo toast');
    expect(
      toast.inverses.map((i) => (i.payload as { workoutExerciseId: string }).workoutExerciseId),
    ).toEqual([B, A]);
  });
});

describe('mergeToasts', () => {
  const undo = (id: string) => ({
    id,
    kind: TOAST_KIND.Undo,
    message: { key: 'ToastLogSet' },
    inverses: [{ kind: K.RemoveExercise, payload: { workoutExerciseId: id } }],
  });
  it('one toast stays as it is; an Info makes the whole one Info; a refusal wins', () => {
    const one = undo(A) as never;
    expect(mergeToasts([one])).toBe(one);
    const info = { id: B, kind: TOAST_KIND.Info, message: { key: 'x' } } as never;
    expect(mergeToasts([one, info])).toMatchObject({ kind: TOAST_KIND.Info });
    const refusal = { id: B, kind: TOAST_KIND.Refusal, message: { key: 'r' } } as never;
    expect(mergeToasts([refusal, one])).toBe(refusal);
    expect(mergeToasts([])).toBeNull();
  });
});
