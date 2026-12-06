import {
  type Command,
  COMMAND_SPECS,
  describeCommand,
  type ImplementedKind,
  type InverseCommand,
  type ParseResult,
  parseCommand,
  withEnvelope,
} from '@tally/shared/commands';

import { applyLocally } from '../db/apply-locally';
import { enqueueCommand } from '../db/outbox';
import { createSqliteReadModel } from '../db/sqlite-read-model';
import { touchedRowsOf } from '../db/touched-rows';
import { consoleSyncErrorReporter, SYNC_ERROR_KIND } from '../sync/report-sync-error';
import { defaultPriorityOf } from './command-priority';
import {
  type Dispatch,
  DISPATCH_FAILURE,
  type DispatchDeps,
  type DispatchInput,
  type DispatchResult,
} from './dispatch-types';
import { projectInto, refreshPending } from './store-writes';
import { showToast, TOAST_KIND } from './toast-store';

// dispatch: the single mutation point (state-model.md). Envelope → Zod → describe → apply on
// SQLite → outbox (unless local) in one transaction → store projection → "Undo" toast.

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
    priority: input.priority ?? defaultPriorityOf(input.kind),
  };
  // kind + payload are re-validated by parseCommand; the cast only joins the union.
  return parseCommand(withEnvelope({ kind: input.kind, payload } as InverseCommand, envelope));
};

/** Whether a command enters the outbox: every kind except the phone-only local ones. */
export const isOutboxKind = (kind: Command['kind']): boolean => !COMMAND_SPECS[kind].local;

const run = (deps: DispatchDeps, command: Command, undoable: boolean): DispatchResult => {
  const model = createSqliteReadModel(deps.db, deps.userId);
  // Describe before apply: the toast names what the command is about to change.
  const description = describeCommand(command, model);
  const enqueue = isOutboxKind(command.kind);
  const result = applyLocally(deps.db, model, command, deps.clock, (changes) => {
    if (enqueue) enqueueCommand(deps.db, command, touchedRowsOf(changes));
  });
  if (!result.ok) return { ok: false, reason: DISPATCH_FAILURE.Refused, refusal: result.refusal };
  projectInto(deps.store, model);
  refreshPending(deps.store, deps.db);
  if (undoable && result.inverse !== undefined && description.ok) {
    const { commandId: id } = command;
    showToast(deps.toasts, {
      id,
      kind: TOAST_KIND.Undo,
      message: description.message,
      inverse: result.inverse,
    });
  }
  if (enqueue) deps.onEnqueued();
  return { ok: true, command, enqueued: enqueue };
};

/** The app's dispatch over one database, store and identity. Never throws. */
export const createDispatcher = (deps: DispatchDeps): Dispatch => {
  const report = deps.reportError ?? consoleSyncErrorReporter;
  const dispatch: Dispatch = (input, options = {}) => {
    try {
      const parsed = buildCommand(deps, input);
      if (!parsed.ok) return { ok: false, reason: DISPATCH_FAILURE.Invalid, issues: parsed.issues };
      return run(deps, parsed.command, options.undoable ?? true);
    } catch (error) {
      // applyLocally rolled back its transaction: nothing of the command was written.
      const detail = `${input.kind}: ${error instanceof Error ? error.message : String(error)}`;
      report(SYNC_ERROR_KIND.LocalApply, detail);
      return { ok: false, reason: DISPATCH_FAILURE.LocalApplyFailed, detail };
    }
  };
  return dispatch;
};
