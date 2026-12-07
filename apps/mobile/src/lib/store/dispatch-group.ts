import { fitsEnvelope, type InverseCommand, withEnvelope } from '@tally/shared/commands';
import { MESSAGE_KEY, type MessageRef } from '@tally/shared/i18n';

import {
  type AnyDispatchInput,
  type Dispatch,
  DISPATCH_FAILURE,
  type DispatchInput,
  type DispatchResult,
} from './dispatch-types';
import type { GestureRunner } from './gesture';
import { showToast, TOAST_KIND, type ToastStore } from './toast-store';

// One gesture that is several commands ("Replace" on a card with done sets: the new card after
// it, then its pending rows marked not done), and the toast's "Undo" of such a gesture. All or
// nothing on the phone: they run inside one savepoint; a refusal, or a command whose inverse is
// missing or too large to send, rolls the savepoint back (SQLite, outbox and store) and shows an
// error. Nothing is compensated by inverse commands, so the outbox never holds a pair that
// cancels out. The server applies the commands one by one; decisions/workout-screen.md orders
// them so that a partial result there is harmless.

export type DispatchGroup = (
  inputs: readonly AnyDispatchInput[],
  message: MessageRef,
) => readonly DispatchResult[];

type Applied = Extract<DispatchResult, { ok: true }>;

const noUndo = { undoable: false } as const;

/** Thrown inside the savepoint to roll it back; never leaves this module. */
class RolledBack extends Error {}

const ROLLED_BACK: DispatchResult = {
  ok: false,
  reason: DISPATCH_FAILURE.LocalApplyFailed,
  detail: 'rolled back with its gesture',
};

/** Runs `fn` in the gesture; `abort()` rolls everything back. False when rolled back. */
const allOrNothing = (gesture: GestureRunner, fn: (abort: () => never) => void): boolean => {
  const abort = (): never => {
    throw new RolledBack();
  };
  try {
    gesture(() => {
      fn(abort);
    });
    return true;
  } catch (error) {
    if (error instanceof RolledBack) return false;
    throw error;
  }
};

/** Runs inverses newest first as one gesture: all applied, or none (false). */
export const runInverses = (
  dispatch: Dispatch,
  inverses: readonly InverseCommand[],
  source: DispatchInput['source'],
  gesture: GestureRunner,
): boolean =>
  allOrNothing(gesture, (abort) => {
    for (const inverse of inverses) {
      const result = dispatch({ kind: inverse.kind, payload: inverse.payload, source }, noUndo);
      if (!result.ok) abort();
    }
  });

const undoable = (result: Applied): InverseCommand | null =>
  result.inverse !== null && fitsEnvelope(withEnvelope(result.inverse, result.command))
    ? result.inverse
    : null;

export const createDispatchGroup =
  (dispatch: Dispatch, toasts: ToastStore, gesture: GestureRunner): DispatchGroup =>
  (inputs, message) => {
    const results: DispatchResult[] = [];
    const inverses: InverseCommand[] = [];
    const done = allOrNothing(gesture, (abort) => {
      for (const input of inputs) {
        // The union of inputs joins Dispatch's generic; each input is one kind's own shape.
        const result = dispatch(input as DispatchInput, noUndo);
        results.push(result);
        const inverse = result.ok ? undoable(result) : null;
        if (inverse === null) abort();
        else inverses.unshift(inverse);
      }
    });
    const id = results.find((r): r is Applied => r.ok)?.command.commandId ?? 'group';
    if (!done) {
      showToast(toasts, {
        id,
        kind: TOAST_KIND.Refusal,
        message: { key: MESSAGE_KEY.ToastGestureFailed },
      });
      return results.map((r) => (r.ok ? ROLLED_BACK : r));
    }
    if (inverses.length > 0) showToast(toasts, { id, kind: TOAST_KIND.Undo, message, inverses });
    return results;
  };
