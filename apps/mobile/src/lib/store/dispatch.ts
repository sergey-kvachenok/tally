import {
  type Command,
  COMMAND_SPECS,
  describeCommand,
  envelopeBytes,
  fitsEnvelope,
  type ImplementedKind,
  type InverseCommand,
  isTelemetryKind,
  type ParseResult,
  type RowChange,
  parseCommand,
  withEnvelope,
} from '@tally/shared/commands';
import type { MessageRef } from '@tally/shared/i18n';

import { applyLocally } from '../db/apply-locally';
import { enqueueCommand } from '../db/outbox';
import type { PhoneReadModel } from '../db/phone-read-model';
import { readThrough } from '../db/read-through';
import { createSqliteReadModel } from '../db/sqlite-read-model';
import { touchedRowsOf } from '../db/touched-rows';
import {
  appSyncErrorReporter,
  type ReportSyncError,
  SYNC_ERROR_KIND,
} from '../sync/report-sync-error';
import { defaultPriorityOf } from './command-priority';
import {
  type Dispatch,
  DISPATCH_FAILURE,
  type DispatchDeps,
  type DispatchInput,
  type DispatchResult,
} from './dispatch-types';
import { applyTouchedRows, patchSync, rowsOfChanges } from './store-writes';
import { showToast, TOAST_KIND, type ToastRequest } from './toast-store';

// dispatch: the single mutation point (state-model.md). Envelope → Zod → describe → apply on
// SQLite → outbox (unless local) in one transaction → store projection → "Undo" toast. A command
// or an "Undo" too large for one envelope is refused or not offered, and reported.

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
    // The kind's own telemetry flag decides it; no caller can override it.
    priority: defaultPriorityOf(input.kind),
  };
  // kind + payload are re-validated by parseCommand; the cast only joins the union.
  return parseCommand(withEnvelope({ kind: input.kind, payload } as InverseCommand, envelope));
};

/** Whether a command enters the outbox: every kind except the phone-only local ones. */
export const isOutboxKind = (kind: Command['kind']): boolean => !COMMAND_SPECS[kind].local;

const messageOf = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

/**
 * The toast after a committed apply: "Undo" when its inverse fits one envelope, else the same
 * message without "Undo", reported (an undo the server would refuse is never offered).
 */
const toastOf = (
  command: Command,
  inverse: InverseCommand,
  message: MessageRef,
  report: ReportSyncError,
): ToastRequest => {
  const id = command.commandId;
  if (fitsEnvelope(withEnvelope(inverse, command))) {
    return { id, kind: TOAST_KIND.Undo, message, inverses: [inverse] };
  }
  report(SYNC_ERROR_KIND.EnvelopeTooLarge, `${command.kind}: its undo does not fit an envelope`);
  return { id, kind: TOAST_KIND.Info, message };
};

/** Store projection, pending counts and the toast after a committed apply. */
const showApplied = (
  deps: DispatchDeps,
  command: Command,
  applied: {
    model: PhoneReadModel;
    changes: readonly RowChange[];
    enqueued: boolean;
    inverse: InverseCommand | undefined;
    message: MessageRef | null;
  },
  report: ReportSyncError,
): void => {
  // Telemetry touches nothing the screens read: no projection, no count, no notification.
  if (isTelemetryKind(command.kind)) return;
  deps.store.batch(() => {
    applyTouchedRows(deps.store, applied.model, rowsOfChanges(applied.changes));
    // One more pending command: counted, not queried (the outbox may hold thousands).
    if (applied.enqueued) {
      const pending = deps.store.getState().sync.pendingNormal + 1;
      patchSync(deps.store, { pendingNormal: pending });
    }
  });
  if (applied.inverse !== undefined && applied.message !== null) {
    showToast(deps.toasts, toastOf(command, applied.inverse, applied.message, report));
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
  const enqueue = isOutboxKind(command.kind);
  // Describe before apply (the toast names what is about to change), only for a toast.
  const toasted = undoable && enqueue && !isTelemetryKind(command.kind);
  const description = toasted ? describeCommand(command, reads) : null;
  const result = applyLocally(deps.db, reads, command, deps.clock, (changes) => {
    if (enqueue) enqueueCommand(deps.db, command, touchedRowsOf(changes));
  });
  if (!result.ok) return { ok: false, reason: DISPATCH_FAILURE.Refused, refusal: result.refusal };
  // Committed from here on: a failure to show it is reported, the answer stays applied.
  try {
    const message = description?.ok === true ? description.message : null;
    const shown = {
      model,
      changes: result.changes,
      enqueued: enqueue,
      inverse: result.inverse,
      message,
    };
    showApplied(deps, command, shown, report);
  } catch (error) {
    report(SYNC_ERROR_KIND.LocalApply, `${command.kind} applied, not shown: ${messageOf(error)}`);
  }
  if (enqueue) deps.onEnqueued();
  return { ok: true, command, enqueued: enqueue, inverse: result.inverse ?? null };
};

/** The app's dispatch over one database, store and identity. Never throws. */
export const createDispatcher = (deps: DispatchDeps): Dispatch => {
  const report = deps.reportError ?? appSyncErrorReporter;
  const dispatch: Dispatch = (input, options = {}) => {
    try {
      const parsed = buildCommand(deps, input);
      if (!parsed.ok) return { ok: false, reason: DISPATCH_FAILURE.Invalid, issues: parsed.issues };
      const { command } = parsed;
      if (isOutboxKind(command.kind) && !fitsEnvelope(command)) {
        // Checked before the local apply: a command the server would refuse is never applied.
        const detail = `${command.kind}: ${String(envelopeBytes(command))} bytes`;
        report(SYNC_ERROR_KIND.EnvelopeTooLarge, detail);
        return { ok: false, reason: DISPATCH_FAILURE.TooLarge, detail };
      }
      return run(deps, command, options.undoable ?? true, report);
    } catch (error) {
      // Thrown before or inside applyLocally, which rolled back: nothing was written.
      const detail = `${input.kind}: ${messageOf(error)}`;
      report(SYNC_ERROR_KIND.LocalApply, detail);
      return { ok: false, reason: DISPATCH_FAILURE.LocalApplyFailed, detail };
    }
  };
  return dispatch;
};
