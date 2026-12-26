import { MESSAGE_KEY } from '@tally/shared/i18n';

import { ERROR_KIND } from '../errors/constants';
import { reportUnlessRefused } from '../db/report-unless-refused';
import { type Dispatch, DISPATCH_FAILURE } from './dispatch-types';
import type { GestureRunner } from './gesture';
import { createDispatchGroup, type DispatchGroup, runInverses } from './dispatch-group';
import { showToast, TOAST_KIND, toastStore, type UndoableToast } from './toast-store';

// The app-wide dispatcher, registered once the runtime has a database.
// Until then dispatch answers not_ready (an error-shaped value, never a throw).

let registered: Dispatch | null = null;
/** Without a database a gesture is only its dispatches. */
const plainGesture: GestureRunner = (fn) => fn();
let gestureRunner: GestureRunner = plainGesture;

export const registerDispatcher = (
  dispatch: Dispatch | null,
  gesture: GestureRunner = plainGesture,
): void => {
  registered = dispatch;
  gestureRunner = gesture;
};

/** One gesture of several dispatches: one transaction, one store notification. */
const runGesture: GestureRunner = (fn) => gestureRunner(fn);

/** Dispatch through the registered dispatcher; stable function identity for hooks. */
export const dispatchCommand: Dispatch = (input, options) =>
  registered === null
    ? { ok: false, reason: DISPATCH_FAILURE.NotReady }
    : registered(input, options);

/**
 * The toast's "Undo": each inverse in order, as one gesture; whether it is undone. A refusal rolls the
 * whole undo back and says so (nothing is half undone). A throw, of a command or of the transaction, is
 * reported and leaves everything as it was, the toast included.
 */
export const undoToast = (toast: UndoableToast): boolean => {
  try {
    const failure = runInverses(dispatchCommand, toast.inverses, runGesture);
    if (failure === null) return true;
    if (failure === DISPATCH_FAILURE.LocalApplyFailed) return false;
  } catch (error) {
    reportUnlessRefused(ERROR_KIND.LocalApply, 'an undo not applied', error);
    return false;
  }
  showToast(toastStore, {
    kind: TOAST_KIND.Refusal,
    message: { key: MESSAGE_KEY.ToastUndoFailed },
  });
  return false;
};

/** Several commands as one gesture with one toast (dispatch-group.ts). */
export const dispatchGroup: DispatchGroup = createDispatchGroup({
  dispatch: dispatchCommand,
  toasts: toastStore,
  gesture: runGesture,
  report: reportUnlessRefused,
});
