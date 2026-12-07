import {
  describeCommand,
  parseCommand,
  withEnvelope,
  type InverseCommand,
} from '@tally/shared/commands';

import type { AppStore } from '../store/app-store';
import { defaultPriorityOf } from '../store/command-priority';
import { type Dispatch, DISPATCH_FAILURE, type DispatchResult } from '../store/dispatch-types';
import { applyTouchedRows, rowsOfChanges } from '../store/store-writes';
import { showToast, TOAST_KIND, type ToastStore } from '../store/toast-store';
import type { PreviewModel } from './preview-model';

// Dispatch of the web previews over the memory model: the same parse, describe, pure apply and
// "Undo" toast as the phone's dispatch, without SQLite, outbox or sync (nothing leaves the page).

type Deps = {
  readonly model: PreviewModel;
  readonly store: AppStore;
  readonly toasts: ToastStore;
  readonly clock: () => Date;
  readonly newId: () => string;
  readonly deviceId: string;
};

export const createPreviewDispatch =
  (deps: Deps): Dispatch =>
  (input, options = {}) => {
    const now = deps.clock();
    const payload =
      typeof input.payload === 'function'
        ? input.payload({ newId: deps.newId, now: now.toISOString() })
        : input.payload;
    const parsed = parseCommand(
      withEnvelope({ kind: input.kind, payload } as InverseCommand, {
        commandId: deps.newId(),
        clientTs: now.toISOString(),
        deviceId: deps.deviceId,
        source: input.source,
        priority: defaultPriorityOf(input.kind),
      }),
    );
    if (!parsed.ok) return { ok: false, reason: DISPATCH_FAILURE.Invalid, issues: parsed.issues };
    const described = describeCommand(parsed.command, deps.model);
    const result = deps.model.execute(parsed.command, () => now);
    if (!result.ok) return { ok: false, reason: DISPATCH_FAILURE.Refused, refusal: result.refusal };
    applyTouchedRows(deps.store, deps.model, rowsOfChanges(result.changes));
    const inverse = result.inverse ?? null;
    if (inverse !== null && described.ok && (options.undoable ?? true)) {
      showToast(deps.toasts, {
        id: parsed.command.commandId,
        kind: TOAST_KIND.Undo,
        message: described.message,
        inverses: [inverse],
      });
    }
    const answer: DispatchResult = { ok: true, command: parsed.command, enqueued: false, inverse };
    return answer;
  };
