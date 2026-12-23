import {
  type Command,
  describeCommand,
  type ImplementedKind,
  type InverseCommand,
  type ParseResult,
  type ReadModel,
  type RowChange,
  parseCommand,
  toSentCommand,
  withEnvelope,
} from '@tally/shared/commands';
import type { MessageRef } from '@tally/shared/i18n';

import { applyLocally } from '../db/apply-locally';
import { enqueueCommand } from '../db/outbox';
import { readThrough } from '../db/read-through';
import { createSqliteReadModel } from '../db/sqlite-read-model';
import { errorDetail } from '../errors/error-detail';
import {
  appSyncErrorReporter,
  type ReportSyncError,
  SYNC_ERROR_KIND,
} from '../sync/report-sync-error';
import {
  type Dispatch,
  DISPATCH_FAILURE,
  type DispatchDeps,
  type DispatchInput,
  type DispatchResult,
} from './dispatch-types';
import { applyTouchedRows, patchSync } from './store-writes';
import { showToast, TOAST_KIND } from './toast-store';

// dispatch: the single mutation point (state-model.md). Envelope → Zod → describe → apply on
// SQLite → outbox in one transaction → store projection → "Undo" toast.

const buildCommand = <K extends ImplementedKind>(
  deps: DispatchDeps,
  input: DispatchInput<K>,
): ParseResult => {
  const now = deps.clock().toISOString();
  const payload =
    typeof input.payload === 'function' ? input.payload({ newId: deps.newId, now }) : input.payload;
  const envelope = {
    commandId: deps.newId(),
    clientTs: now,
    deviceId: deps.deviceId,
    source: input.source,
  };
  // kind + payload are re-validated by parseCommand; TypeScript cannot pair them through K.
  return parseCommand(withEnvelope({ kind: input.kind, payload } as InverseCommand, envelope));
};

/** Store projection, pending counts and the toast after a committed apply. */
const showApplied = (
  deps: DispatchDeps,
  command: Command,
  applied: {
    model: ReadModel;
    changes: readonly RowChange[];
    inverse: InverseCommand | undefined;
    message: MessageRef | null;
  },
): void => {
  deps.store.batch(() => {
    applyTouchedRows(deps.store, applied.model, applied.changes);
    // One more pending command: counted, not queried (the outbox may hold thousands).
    patchSync(deps.store, { pending: deps.store.getState().sync.pending + 1 });
  });
  if (applied.inverse !== undefined && applied.message !== null) {
    const { inverse, message } = applied;
    showToast(deps.toasts, {
      id: command.commandId,
      kind: TOAST_KIND.Undo,
      message,
      inverses: [inverse],
    });
  }
};

const run = (
  deps: DispatchDeps,
  command: Command,
  undoable: boolean,
  report: ReportSyncError,
): DispatchResult => {
  const model = createSqliteReadModel(deps.db, deps.userId);
  // Describe and apply read each row once; the store then reads what was written afresh.
  const reads = readThrough(model);
  // Describe before apply (the toast names what is about to change), only for a toast.
  const description = undoable ? describeCommand(command, reads) : null;
  const result = applyLocally(deps.db, reads, command, deps.clock, (applied) => {
    enqueueCommand(deps.db, toSentCommand(command, applied.changes));
  });
  if (!result.ok) return { ok: false, reason: DISPATCH_FAILURE.Refused, refusal: result.refusal };
  // Applied from here on: a failure to start the sync or to show it is reported, and changes
  // neither the answer nor the other.
  try {
    deps.onEnqueued();
  } catch (error) {
    report(SYNC_ERROR_KIND.Wake, `${command.kind} applied, sync not woken: ${errorDetail(error)}`);
  }
  try {
    const message = description?.ok === true ? description.message : null;
    const shown = {
      model,
      changes: result.changes,
      inverse: result.inverse,
      message,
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
      const parsed = buildCommand(deps, input);
      if (!parsed.ok) return { ok: false, reason: DISPATCH_FAILURE.Invalid, issues: parsed.issues };
      return run(deps, parsed.command, options.undoable ?? true, report);
    } catch (error) {
      // Thrown before or inside applyLocally, which rolled back: nothing was written.
      const detail = `${input.kind}: ${errorDetail(error)}`;
      report(SYNC_ERROR_KIND.LocalApply, detail);
      return { ok: false, reason: DISPATCH_FAILURE.LocalApplyFailed, detail };
    }
  };
  return dispatch;
};
