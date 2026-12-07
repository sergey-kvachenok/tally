import { COMMAND_SOURCE, type CommandSource } from '@tally/shared/commands';
import { MESSAGE_KEY } from '@tally/shared/i18n';

import { type Dispatch, DISPATCH_FAILURE } from './dispatch-types';
import type { GestureRunner } from './gesture';
import { createDispatchGroup, type DispatchGroup, runInverses } from './dispatch-group';
import { showToast, TOAST_KIND, type ToastRequest, toastStore } from './toast-store';

// The app-wide dispatcher, registered once the runtime has a database and an identity.
// Until then dispatch answers not_ready (an error-shaped value, never a throw).

let registered: Dispatch | null = null;
let gestureRunner: GestureRunner = (fn) => fn();

export const registerDispatcher = (dispatch: Dispatch | null, gesture?: GestureRunner): void => {
  registered = dispatch;
  if (gesture !== undefined) gestureRunner = gesture;
};

/** One gesture of several dispatches: one transaction, one store notification. */
export const runGesture: GestureRunner = (fn) => gestureRunner(fn);

/** Dispatch through the registered dispatcher; stable function identity for hooks. */
export const dispatchCommand: Dispatch = (input, options) =>
  registered === null
    ? { ok: false, reason: DISPATCH_FAILURE.NotReady }
    : registered(input, options);

/**
 * The toast's "Undo": each inverse in order with a fresh envelope, as one gesture; a refusal
 * rolls the whole undo back and says so (nothing is half undone).
 */
export const undoToast = (
  toast: Extract<ToastRequest, { kind: 'undo' }>,
  source: CommandSource = COMMAND_SOURCE.Ui,
): boolean => {
  const done = runInverses(dispatchCommand, toast.inverses, source, runGesture);
  if (!done) {
    const message = { key: MESSAGE_KEY.ToastUndoFailed };
    showToast(toastStore, { id: `${toast.id}-undo`, kind: TOAST_KIND.Refusal, message });
  }
  return done;
};

/** Several commands as one gesture with one toast (dispatch-group.ts). */
export const dispatchGroup: DispatchGroup = createDispatchGroup(
  dispatchCommand,
  toastStore,
  runGesture,
);
