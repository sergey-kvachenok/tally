import { fitsEnvelope, type InverseCommand, withEnvelope } from '@tally/shared/commands';
import type { MessageRef } from '@tally/shared/i18n';

import type { Dispatch, DispatchInput, DispatchResult } from './dispatch-types';
import { showToast, TOAST_KIND, type ToastStore } from './toast-store';

// One gesture that is several commands (requirements "Заменить" with done sets: a new card
// after the old one + its pending sets marked not done). Each command applies on its own;
// one toast with the gesture's message; its "Undo" runs their inverses newest first.

export type DispatchGroup = (
  inputs: readonly DispatchInput[],
  message: MessageRef,
) => readonly DispatchResult[];

const fitsOne = (inverse: InverseCommand, result: DispatchResult): boolean =>
  result.ok && fitsEnvelope(withEnvelope(inverse, result.command));

/** Dispatches in order and stops at the first failure; the applied ones stay undoable. */
export const createDispatchGroup =
  (dispatch: Dispatch, toasts: ToastStore): DispatchGroup =>
  (inputs, message) => {
    const results: DispatchResult[] = [];
    for (const input of inputs) {
      const result = dispatch(input, { undoable: false });
      results.push(result);
      if (!result.ok) break;
    }
    const applied = results.filter((r) => r.ok);
    const last = applied.at(-1);
    if (last === undefined) return results;
    const inverses = applied.map((r) => r.inverse).reverse();
    const undoable = inverses.every(
      (inverse, i) => inverse !== null && fitsOne(inverse, applied[applied.length - 1 - i] ?? last),
    );
    const id = last.command.commandId;
    showToast(
      toasts,
      undoable
        ? { id, kind: TOAST_KIND.Undo, message, inverses: inverses.filter((x) => x !== null) }
        : { id, kind: TOAST_KIND.Info, message },
    );
    return results;
  };
