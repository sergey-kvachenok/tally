import { MESSAGE_KEY } from '@tally/shared/i18n';

import { type Dispatch, DISPATCH_FAILURE } from './dispatch-types';
import type { GestureRunner } from './gesture';
import { createDispatchGroup, type DispatchGroup, runInverses } from './dispatch-group';
import { showToast, TOAST_KIND, toastStore, type UndoableToast } from './toast-store';

// The app-wide dispatcher, registered once the runtime has a database.
// Until then dispatch answers not_ready (an error-shaped value, never a throw).

let registered: Dispatch | null = null;
let gestureRunner: GestureRunner = (fn) => fn();

export const registerDispatcher = (dispatch: Dispatch | null, gesture?: GestureRunner): void => {
  registered = dispatch;
  if (gesture !== undefined) gestureRunner = gesture;
};

/** One gesture of several dispatches: one transaction, one store notification. */
const runGesture: GestureRunner = (fn) => gestureRunner(fn);

/** Dispatch through the registered dispatcher; stable function identity for hooks. */
export const dispatchCommand: Dispatch = (input, options) =>
  registered === null
    ? { ok: false, reason: DISPATCH_FAILURE.NotReady }
    : registered(input, options);

/**
 * The toast's "Undo": each inverse in order, as one gesture; a refusal
 * rolls the whole undo back and says so (nothing is half undone).
 */
export const undoToast = (toast: UndoableToast): boolean => {
  const done = runInverses(dispatchCommand, toast.inverses, runGesture);
  if (!done) {
    const message = { key: MESSAGE_KEY.ToastUndoFailed };
    showToast(toastStore, { kind: TOAST_KIND.Refusal, message });
  }
  return done;
};

/** Several commands as one gesture with one toast (dispatch-group.ts). */
export const dispatchGroup: DispatchGroup = createDispatchGroup(
  dispatchCommand,
  toastStore,
  runGesture,
);
