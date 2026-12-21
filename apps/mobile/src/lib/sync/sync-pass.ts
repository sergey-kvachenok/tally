import {
  checkBatchPreconditions,
  type RefusedOutcome,
  validateAnswer,
} from '@tally/shared/commands';

import type { LocalDb } from '../db/local-db';
import { countOutbox, decodeEntries, markOutboxRefused, removeFromOutbox } from '../db/outbox';
import { errorDetail } from '../errors/error-detail';
import { CLIENT_RPC } from './client-rpc.generated';
import { OUTBOX_BATCH_SIZE } from './constants';
import { createIncidentReporter } from './incident-reporter';
import { limitAfterDelivery, limitAfterFailure, nextBatch } from './outbox-batch';
import {
  CLASS_POLICY,
  classifyCall,
  classifyRefusal,
  failedOnSession,
  type StopClass,
  SYNC_CLASS,
  SYNC_PHASE,
  type SyncClass,
  type SyncPhase,
  type SyncStop,
} from './outcome-class';
import { ensureRegistered, markReregisterNeeded } from './registration';
import type { ReportSyncError } from './report-sync-error';
import { callServer, type ServerCallDeps } from './server-call';

// One sync pass of a registered-or-registering phone: register when the state asks for it, then
// send the outbox in batches (outbox-batch.ts) until it is empty or a class stops the pass
// (outcome-class.ts). Each answer is accepted by the shared answer rules first; then its applied
// prefix leaves the outbox and its terminal outcome is settled, in one transaction. What triggers a
// pass and when it is tried again is the caller's. A pass never rejects.

export type SyncPassResult =
  | { readonly done: true }
  | { readonly done: false; readonly cls: StopClass; readonly stop: SyncStop };

export type SyncDeps = {
  readonly db: LocalDb;
  readonly call: ServerCallDeps;
  readonly deviceId: string;
  readonly report: ReportSyncError;
  /**
   * The outbox may not be what the store shows (pending and refused counts): after each settled
   * answer, and at the end of a pass that found nothing to send, which makes up for a refresh
   * that failed after an answer was settled.
   */
  readonly onOutboxChanged: () => void;
};

type Stopped = Extract<SyncPassResult, { done: false }>;
/** A batch delivered and settled with nothing to stop for: the pass goes on. */
const SENT = 'sent';
/** The outbox is empty. */
const EMPTY = 'empty';
type Step = typeof SENT | typeof EMPTY | Stopped;

const { ApplyCommands } = CLIENT_RPC;

/** The applied prefix leaves the outbox and the terminal outcome is recorded, all or nothing. */
const settle = (
  deps: SyncDeps,
  ids: readonly string[],
  applied: number,
  terminal: { readonly outcome: RefusedOutcome; readonly cls: SyncClass } | null,
): void => {
  deps.db.transaction(() => {
    removeFromOutbox(deps.db, ids.slice(0, applied));
    const id = terminal === null ? undefined : ids[terminal.outcome.index];
    if (terminal === null || id === undefined) return;
    if (terminal.cls === SYNC_CLASS.RuleRefusal) {
      markOutboxRefused(deps.db, id, terminal.outcome.refusalReason);
    }
    if (terminal.cls === SYNC_CLASS.Reregister) markReregisterNeeded(deps.db, deps.call.userId);
  });
};

/** The pass stops at `cls`, as the policy of the class says. */
const stopAt = (cls: StopClass): Stopped => ({ done: false, cls, stop: CLASS_POLICY[cls].stop });

/** The pass's sync state: its batch limit, its incidents, the heads re-registered for. */
export const createSync = (
  deps: SyncDeps,
): { readonly syncOnce: () => Promise<SyncPassResult> } => {
  const incidents = createIncidentReporter(deps.report);
  const limit = { value: OUTBOX_BATCH_SIZE };
  /** Heads that had their one re-registration in this process run (a restart renews it). */
  const reregistered = new Set<string>();

  const stopped = (
    phase: SyncPhase,
    head: string | null,
    cls: StopClass,
    detail: string,
  ): Stopped => {
    incidents.failed(phase, head, cls, detail);
    return stopAt(cls);
  };

  /** Nothing to send: done, or held behind a refused command (reported when it was refused). */
  const nothingToSend = (): Step => {
    deps.onOutboxChanged();
    if (countOutbox(deps.db).refused > 0) return stopAt(SYNC_CLASS.RuleRefusal);
    incidents.ended(SYNC_PHASE.Send);
    return EMPTY;
  };

  const register = async (): Promise<Stopped | null> => {
    const result = await ensureRegistered({
      db: deps.db,
      call: deps.call,
      deviceId: deps.deviceId,
    });
    if (!result.ok) return stopped(SYNC_PHASE.Register, null, result.cls, result.detail);
    incidents.ended(SYNC_PHASE.Register);
    return null;
  };

  const sendNext = async (): Promise<Step> => {
    const entries = nextBatch(deps.db, limit.value);
    const [first] = entries;
    if (first === undefined) return nothingToSend();
    const head = String(first.commandId);
    const decoded = decodeEntries(entries);
    if (!decoded.ok) return stopped(SYNC_PHASE.Send, head, SYNC_CLASS.LocalCorrupt, decoded.detail);
    const batch = checkBatchPreconditions(decoded.commands);
    if (!batch.ok) return stopped(SYNC_PHASE.Send, head, SYNC_CLASS.LocalCorrupt, batch.issue);
    const ids = batch.commands.map((command) => command.commandId);
    const call = await callServer(deps.call, ApplyCommands.name, {
      [ApplyCommands.args.commands]: batch.commands,
    });
    if (!call.ok) {
      limit.value = limitAfterFailure(limit.value, ids.length, call);
      return stopped(
        SYNC_PHASE.Send,
        failedOnSession(call) ? null : head,
        classifyCall(SYNC_PHASE.Send, call, ids.length),
        call.detail,
      );
    }
    const verdict = validateAnswer(ids, call.data);
    if (!verdict.ok) return stopped(SYNC_PHASE.Send, head, SYNC_CLASS.Malformed, verdict.issue);
    limit.value = limitAfterDelivery(limit.value);
    const outcome = verdict.terminal;
    const refusedId = outcome === null ? null : (ids[outcome.index] ?? null);
    const cls =
      outcome === null || refusedId === null
        ? null
        : classifyRefusal(outcome, reregistered.has(refusedId));
    settle(deps, ids, verdict.applied, outcome === null || cls === null ? null : { outcome, cls });
    // Settled: what must be said of it comes first, since the refresh may throw.
    if (outcome === null || cls === null || refusedId === null) {
      incidents.ended(SYNC_PHASE.Send);
      deps.onOutboxChanged();
      return SENT;
    }
    if (cls !== SYNC_CLASS.Reregister) {
      const stop = stopped(SYNC_PHASE.Send, refusedId, cls, outcome.refusalReason);
      deps.onOutboxChanged();
      return stop;
    }
    reregistered.add(refusedId);
    deps.onOutboxChanged();
    return (await register()) ?? SENT;
  };

  const syncOnce = async (): Promise<SyncPassResult> => {
    try {
      const notRegistered = await register();
      if (notRegistered !== null) return notRegistered;
      for (;;) {
        const step = await sendNext();
        if (step === EMPTY) return { done: true };
        if (step !== SENT) return step;
      }
    } catch (error) {
      return stopped(SYNC_PHASE.Send, null, SYNC_CLASS.LocalFailure, errorDetail(error));
    }
  };

  return { syncOnce };
};
