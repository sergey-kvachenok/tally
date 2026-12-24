import {
  type Command,
  describeCommand,
  type InverseCommand,
  type ReadModel,
  type RowChange,
  toSentCommand,
} from '@tally/shared/commands';
import type { MessageRef } from '@tally/shared/i18n';

import { applyLocally } from '../db/apply-locally';
import { clientTsAt } from '../db/client-ts';
import { enqueueCommand } from '../db/outbox';
import { readThrough } from '../db/read-through';
import { createSqliteReadModel } from '../db/sqlite-read-model';
import { errorDetail } from '../errors/error-detail';
import {
  appSyncErrorReporter,
  type ReportSyncError,
  SYNC_ERROR_KIND,
} from '../sync/report-sync-error';
import { buildCommand } from './build-command';
import {
  type Dispatch,
  DISPATCH_FAILURE,
  type DispatchDeps,
  type DispatchOptions,
  type DispatchResult,
} from './dispatch-types';
import { applyTouchedRows, patchSync } from './store-writes';
import { showUndo } from './toast-store';

// dispatch: the single mutation point (state-model.md). Envelope → Zod → describe → apply on
// SQLite → outbox in one transaction → store projection → "Undo" toast. A command that changed
// nothing ends after the apply.

/** Store projection, pending counts and the toast after a committed apply. */
const showApplied = (
  deps: DispatchDeps,
  command: Command,
  applied: {
    model: ReadModel;
    changes: readonly RowChange[];
    inverse: InverseCommand | undefined;
    message: MessageRef | null;
    onUndone: DispatchOptions['onUndone'];
  },
): void => {
  deps.store.batch(() => {
    applyTouchedRows(deps.store, applied.model, applied.changes);
    // One more pending command: counted, not queried (the outbox may hold thousands).
    patchSync(deps.store, { pending: deps.store.getState().sync.pending + 1 });
  });
  showUndo(deps.toasts, { commandId: command.commandId, ...applied });
};

const run = (
  deps: DispatchDeps,
  command: Command,
  { undoable = true, message: given, onUndone }: DispatchOptions,
  report: ReportSyncError,
): DispatchResult => {
  const model = createSqliteReadModel(deps.db, deps.userId);
  // Describe and apply read each row once; the store then reads what was written afresh.
  const reads = readThrough(model);
  // Describe before apply (the toast names what is about to change), only for a toast.
  const description = undoable && given === undefined ? describeCommand(command, reads) : null;
  const result = applyLocally(deps.db, reads, command, deps.clock, (applied) => {
    if (applied.changes.length > 0) {
      enqueueCommand(deps.db, toSentCommand(command, applied.changes));
    }
  });
  if (!result.ok) return { ok: false, reason: DISPATCH_FAILURE.Refused, refusal: result.refusal };
  // It changed nothing: there is nothing to send, to show or to undo.
  if (result.changes.length === 0) return { ok: true, command, inverse: null };
  // Applied from here on: a failure to start the sync or to show it is reported, and changes
  // neither the answer nor the other.
  try {
    deps.onEnqueued();
  } catch (error) {
    report(SYNC_ERROR_KIND.Wake, `${command.kind} applied, sync not woken: ${errorDetail(error)}`);
  }
  try {
    const message = given ?? (description?.ok === true ? description.message : null);
    const shown = {
      model,
      changes: result.changes,
      inverse: result.inverse,
      message,
      onUndone,
    };
    showApplied(deps, command, shown);
  } catch (error) {
    report(SYNC_ERROR_KIND.LocalApply, `${command.kind} applied, not shown: ${errorDetail(error)}`);
  }
  return { ok: true, command, inverse: result.inverse ?? null };
};

/** The app's dispatch over one database, store and identity. Never throws. */
export const createDispatcher = (deps: DispatchDeps): Dispatch => {
  const report = deps.reportError ?? appSyncErrorReporter;
  const dispatch: Dispatch = (input, options = {}) => {
    try {
      const parsed = buildCommand(
        { ...deps, clientTsAt: (now) => clientTsAt(deps.db, now) },
        input,
      );
      if (!parsed.ok) return { ok: false, reason: DISPATCH_FAILURE.Invalid, issues: parsed.issues };
      return run(deps, parsed.command, options, report);
    } catch (error) {
      // Thrown before or inside applyLocally, which rolled back: nothing was written.
      const detail = `${input.kind}: ${errorDetail(error)}`;
      report(SYNC_ERROR_KIND.LocalApply, detail);
      return { ok: false, reason: DISPATCH_FAILURE.LocalApplyFailed, detail };
    }
  };
  return dispatch;
};
