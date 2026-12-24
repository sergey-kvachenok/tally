import { describeCommand } from '@tally/shared/commands';
import { type MemoryModel, TEST_ID } from '@tally/shared/testing';

import type { AppStore } from '../store/app-store';
import { buildCommand } from '../store/build-command';
import { type Dispatch, DISPATCH_FAILURE } from '../store/dispatch-types';
import { newUuid } from '../store/new-uuid';
import { applyTouchedRows } from '../store/store-writes';
import { showUndo, type ToastStore } from '../store/toast-store';

/** The dispatch of a preview: the shared applier over the fixture's memory model; nothing is queued. */
export const createPreviewDispatcher =
  (model: MemoryModel, store: AppStore, toasts: ToastStore): Dispatch =>
  (input, { undoable = true, message, onUndone } = {}) => {
    const clock = () => new Date();
    const parsed = buildCommand(
      { clock, newId: newUuid, deviceId: TEST_ID.Device, clientTsAt: (now) => now },
      input,
    );
    if (!parsed.ok) return { ok: false, reason: DISPATCH_FAILURE.Invalid, issues: parsed.issues };
    const { command } = parsed;
    const description = undoable && message === undefined ? describeCommand(command, model) : null;
    const result = model.execute(command, clock);
    if (!result.ok) {
      return { ok: false, reason: DISPATCH_FAILURE.Refused, refusal: result.refusal };
    }
    applyTouchedRows(store, model, result.changes);
    showUndo(toasts, {
      commandId: command.commandId,
      inverse: result.inverse,
      message: message ?? (description?.ok === true ? description.message : null),
      onUndone,
    });
    return { ok: true, command, inverse: result.inverse ?? null };
  };
