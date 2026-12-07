import { COMMAND_SOURCE, type CommandSource } from '@tally/shared/commands';

import { type Dispatch, DISPATCH_FAILURE, type DispatchResult } from './dispatch-types';
import { createDispatchGroup, type DispatchGroup } from './dispatch-group';
import { type ToastRequest, toastStore } from './toast-store';

// The app-wide dispatcher, registered once the runtime has a database and an identity.
// Until then dispatch answers not_ready (an error-shaped value, never a throw).

let registered: Dispatch | null = null;

export const registerDispatcher = (dispatch: Dispatch | null): void => {
  registered = dispatch;
};

/** Dispatch through the registered dispatcher; stable function identity for hooks. */
export const dispatchCommand: Dispatch = (input, options) =>
  registered === null
    ? { ok: false, reason: DISPATCH_FAILURE.NotReady }
    : registered(input, options);

/** The toast's "Undo": each inverse in order, with a fresh envelope from the undoing gesture. */
export const undoToast = (
  toast: Extract<ToastRequest, { kind: 'undo' }>,
  source: CommandSource = COMMAND_SOURCE.Ui,
): readonly DispatchResult[] =>
  toast.inverses.map((inverse) =>
    dispatchCommand({ kind: inverse.kind, payload: inverse.payload, source }, { undoable: false }),
  );

/** Several commands as one gesture with one toast (dispatch-group.ts). */
export const dispatchGroup: DispatchGroup = createDispatchGroup(dispatchCommand, toastStore);
