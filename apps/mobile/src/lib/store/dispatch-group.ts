import { fitsEnvelope, type InverseCommand, withEnvelope } from '@tally/shared/commands';
import { MESSAGE_KEY, type MessageRef } from '@tally/shared/i18n';

import type { AnyDispatchInput, Dispatch, DispatchInput, DispatchResult } from './dispatch-types';
import { showToast, TOAST_KIND, type ToastStore } from './toast-store';

// One gesture that is several commands ("Replace" on a card with done sets: the new card after
// it, then its pending rows marked not done). All or nothing on the phone: a refusal undoes the
// commands already applied (their inverses, newest first) and shows an error; full success
// shows one toast whose "Undo" runs the inverses newest first and stops at a refusal. The
// server applies the commands one by one; decisions/workout-screen.md orders them so that a
// partial result there is harmless.

export type DispatchGroup = (
  inputs: readonly AnyDispatchInput[],
  message: MessageRef,
) => readonly DispatchResult[];

type Applied = Extract<DispatchResult, { ok: true }>;

const noUndo = { undoable: false } as const;

/** Runs inverses newest first; stops at the first refusal. True when all applied. */
export const runInverses = (
  dispatch: Dispatch,
  inverses: readonly InverseCommand[],
  source: DispatchInput['source'],
): boolean => {
  for (const inverse of inverses) {
    const result = dispatch({ kind: inverse.kind, payload: inverse.payload, source }, noUndo);
    if (!result.ok) return false;
  }
  return true;
};

const undoableOf = (applied: readonly Applied[]): readonly InverseCommand[] | null => {
  const inverses: InverseCommand[] = [];
  for (const result of [...applied].reverse()) {
    if (result.inverse === null || !fitsEnvelope(withEnvelope(result.inverse, result.command)))
      return null;
    inverses.push(result.inverse);
  }
  return inverses;
};

export const createDispatchGroup =
  (dispatch: Dispatch, toasts: ToastStore): DispatchGroup =>
  (inputs, message) => {
    const applied: Applied[] = [];
    for (const input of inputs) {
      // The union of inputs joins Dispatch's generic; each input is one kind's own shape.
      const result = dispatch(input as DispatchInput, noUndo);
      if (!result.ok) {
        const inverses = undoableOf(applied) ?? [];
        runInverses(dispatch, inverses, input.source);
        const id = applied.at(-1)?.command.commandId ?? 'group';
        showToast(toasts, {
          id,
          kind: TOAST_KIND.Refusal,
          message: { key: MESSAGE_KEY.ToastGestureFailed },
        });
        return [...applied, result];
      }
      applied.push(result);
    }
    const last = applied.at(-1);
    if (last === undefined) return applied;
    const inverses = undoableOf(applied);
    const id = last.command.commandId;
    showToast(
      toasts,
      inverses === null
        ? { id, kind: TOAST_KIND.Info, message }
        : { id, kind: TOAST_KIND.Undo, message, inverses },
    );
    return applied;
  };
