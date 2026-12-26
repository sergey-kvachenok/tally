import type { Command } from '@tally/shared/commands';
import { MESSAGE_KEY, type MessageRef } from '@tally/shared/i18n';

import {
  type AnyDispatchInput,
  type Dispatch,
  DISPATCH_FAILURE,
  type DispatchFailure,
  type DispatchResult,
} from './dispatch-types';
import type { GestureRunner } from './gesture';
import { showToast, TOAST_KIND, type ToastStore } from './toast-store';

// One gesture that is several commands, and the toast's "Undo" of such a gesture. All or
// nothing on the phone: they run inside one savepoint; a refusal, or a command without an
// inverse, rolls the savepoint back (SQLite and the store) and shows an error.

export type DispatchGroup = (
  inputs: readonly AnyDispatchInput[],
  message: MessageRef,
) => readonly DispatchResult[];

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

/**
 * Runs inverses newest first as one gesture: all applied, or none. Null when applied, else why the first
 * one was not.
 */
export const runInverses = (
  dispatch: Dispatch,
  inverses: readonly Command[],
  gesture: GestureRunner,
): DispatchFailure | null => {
  let failure: DispatchFailure | null = null;
  allOrNothing(gesture, (abort) => {
    for (const inverse of inverses) {
      const result = dispatch(inverse, noUndo);
      if (!result.ok) {
        failure = result.reason;
        abort();
      }
    }
  });
  return failure;
};

export const createDispatchGroup =
  (dispatch: Dispatch, toasts: ToastStore, gesture: GestureRunner): DispatchGroup =>
  (inputs, message) => {
    const results: DispatchResult[] = [];
    const inverses: Command[] = [];
    const done = allOrNothing(gesture, (abort) => {
      for (const input of inputs) {
        // The union of inputs joins Dispatch's generic; each input is one kind's own shape.
        const result = dispatch(input as Command, noUndo);
        results.push(result);
        const inverse = result.ok ? result.inverse : null;
        if (inverse === null) abort();
        else inverses.unshift(inverse);
      }
    });
    if (!done) {
      showToast(toasts, {
        kind: TOAST_KIND.Refusal,
        message: { key: MESSAGE_KEY.ToastGestureFailed },
      });
      return results.map((r) => (r.ok ? ROLLED_BACK : r));
    }
    if (inverses.length > 0) showToast(toasts, { kind: TOAST_KIND.Undo, message, inverses });
    return results;
  };
