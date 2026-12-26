import type { MemoryModel } from '@tally/shared/testing';

import { systemClock, systemZone } from '../runtime/system-clock';
import type { AppStore } from '../store/app-store';
import { buildCommand } from '../store/build-command';
import { type Dispatch, DISPATCH_FAILURE } from '../store/dispatch-types';
import { newUuid } from '../store/new-uuid';
import { applyTouchedRows } from '../store/store-writes';
import { toastMessageOf } from '../store/toast-message';
import { showUndo, type ToastStore } from '../store/toast-store';

/** The dispatch of a preview: the shared applier over the fixture's memory model. */
export const createPreviewDispatcher =
  (model: MemoryModel, store: AppStore, toasts: ToastStore): Dispatch =>
  (input, options = {}) => {
    const parsed = buildCommand({ clock: systemClock, zone: systemZone, newId: newUuid }, input);
    if (!parsed.ok) return { ok: false, reason: DISPATCH_FAILURE.Invalid, issues: parsed.issues };
    const { command } = parsed;
    const message = toastMessageOf(command, model, options);
    const result = model.execute(command);
    if (!result.ok) {
      return { ok: false, reason: DISPATCH_FAILURE.Refused, refusal: result.refusal };
    }
    applyTouchedRows(store, model, result.changes);
    showUndo(toasts, {
      inverse: result.inverse,
      message,
      onUndone: options.onUndone,
    });
    return { ok: true, inverse: result.inverse ?? null };
  };
