import {
  checkBatchPreconditions,
  type RefusedOutcome,
  validateAnswer,
} from '@tally/shared/commands';

import type { LocalDb } from '../db/local-db';
import { countOutbox, decodeEntries, markOutboxRefused, removeFromOutbox } from '../db/outbox';
import { errorDetail } from '../errors/error-detail';
import type { EnsureBound } from './account-binding';
import { CLIENT_RPC } from './client-rpc.generated';
import { OUTBOX_BATCH_SIZE } from './constants';
import { createIncidentReporter } from './incident-reporter';
import { limitAfterDelivery, limitAfterFailure, nextBatch } from './outbox-batch';
import {
  classifyCall,
  classifyRefusal,
  failedOnSession,
  isFailure,
  type StopClass,
  stopOf,
  SYNC_CLASS,
  SYNC_PHASE,
  type SyncClass,
  type SyncPhase,
  type SyncStop,
} from './outcome-class';
import { ensureRegistered, markReregisterNeeded } from './registration';
import type { ReportSyncError } from './report-sync-error';
import { callServer, type ServerCallDeps } from './server-call';

// One sync pass: bind the phone to its account when it has none, register it when the state asks
// for it, then send the outbox in batches (outbox-batch.ts) until it is empty or a class stops the pass
// (outcome-class.ts). Each answer is accepted by the shared answer rules first; then its applied
// prefix leaves the outbox and its terminal outcome is settled, in one transaction. What triggers a
// pass and when it is tried again: sync-engine.ts. A pass never rejects.

export type SyncPassResult =
  | { readonly done: true }
  | { readonly done: false; readonly cls: StopClass; readonly stop: SyncStop };

export type SyncDeps = {
  readonly db: LocalDb;
  readonly ensureBound: EnsureBound;
  /** What every call needs but the user, whom the binding gives. */
  readonly call: Omit<ServerCallDeps, 'userId'>;
  readonly deviceId: string;
  readonly report: ReportSyncError;
  /**
   * The outbox may not be what the store shows (pending and refused counts): after each settled
   * answer, and at the start of every pass, which makes up for a refresh that failed after one.
   */
  readonly onOutboxChanged: () => void;
};

export type Sync = {
  readonly syncOnce: SyncOnce;
  /**
   * How many batches were handed to the server in this run, answered or not. While it stands still,
   * no waiting command can have reached the server.
   */
  readonly batchesSent: () => number;
};

type Stopped = Extract<SyncPassResult, { done: false }>;
/** A batch delivered and settled with nothing to stop for: the pass goes on. */
const SENT = 'sent';
/** The outbox is empty. */
const EMPTY = 'empty';
type Step = typeof SENT | typeof EMPTY | Stopped;
/** What the steps of one pass share: the calls of the user it is for, and who hears of progress. */
type Pass = { readonly call: ServerCallDeps; readonly onProgress: () => void };

const { ApplyCommands } = CLIENT_RPC;

/** The applied prefix leaves the outbox and the terminal outcome is recorded, all or nothing. */
const settle = (
  deps: SyncDeps,
  userId: string,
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
    if (terminal.cls === SYNC_CLASS.Reregister) markReregisterNeeded(deps.db, userId);
  });
};

/** The pass stops at `cls`, as the policy of the class says. */
const stopAt = (cls: StopClass): Stopped => ({ done: false, cls, stop: stopOf(cls) });

/** One pass; `onProgress` is called whenever it got something done, however it ends. */
export type SyncOnce = (onProgress?: () => void) => Promise<SyncPassResult>;

/**
 * The sync's state, made once per process run, before the phone has an account: the batch limit, the
 * incidents (the binding's included), the heads re-registered for.
 */
export const createSync = (deps: SyncDeps): Sync => {
  const incidents = createIncidentReporter(deps.report);
  const limit = { value: OUTBOX_BATCH_SIZE };
  let sent = 0;
  /** Heads that had their one re-registration in this process run (a restart renews it). */
  const reregistered = new Set<string>();

  const stopped = (
    phase: SyncPhase,
    head: string | null,
    cls: StopClass,
    detail: string,
  ): Stopped => {
    if (isFailure(cls)) incidents.failed(phase, head, cls, detail);
    return stopAt(cls);
  };

  /** Nothing to send: done, or held behind a refused command (reported when it was refused). */
  const nothingToSend = (): Step => {
    if (countOutbox(deps.db).refused > 0) return stopAt(SYNC_CLASS.RuleRefusal);
    incidents.ended(SYNC_PHASE.Send);
    return EMPTY;
  };

  const register = async ({ call, onProgress }: Pass): Promise<Stopped | null> => {
    const result = await ensureRegistered({ db: deps.db, call, deviceId: deps.deviceId });
    if (!result.ok) return stopped(SYNC_PHASE.Register, null, result.cls, result.detail);
    incidents.ended(SYNC_PHASE.Register);
    if (result.isNew) onProgress();
    return null;
  };

  const sendNext = async (pass: Pass): Promise<Step> => {
    const entries = nextBatch(deps.db, limit.value);
    const [first] = entries;
    if (first === undefined) return nothingToSend();
    const head = String(first.commandId);
    const decoded = decodeEntries(entries);
    if (!decoded.ok) return stopped(SYNC_PHASE.Send, head, SYNC_CLASS.LocalCorrupt, decoded.detail);
    const batch = checkBatchPreconditions(decoded.commands);
    if (!batch.ok) return stopped(SYNC_PHASE.Send, head, SYNC_CLASS.LocalCorrupt, batch.issue);
    const ids = batch.commands.map((command) => command.commandId);
    sent += 1;
    const call = await callServer(pass.call, ApplyCommands.name, {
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
    const terminal = outcome === null || cls === null ? null : { outcome, cls };
    settle(deps, pass.call.userId, ids, verdict.applied, terminal);
    if (verdict.applied > 0) pass.onProgress();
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
    return (await register(pass)) ?? SENT;
  };

  const syncOnce: SyncOnce = async (onProgress = () => undefined) => {
    try {
      deps.onOutboxChanged();
      const bound = await deps.ensureBound();
      if (!bound.ok) return stopped(SYNC_PHASE.Bind, null, bound.cls, bound.detail);
      incidents.ended(SYNC_PHASE.Bind);
      if (bound.isNew) onProgress();
      const pass = { call: { ...deps.call, userId: bound.userId }, onProgress };
      const notRegistered = await register(pass);
      if (notRegistered !== null) return notRegistered;
      for (;;) {
        const step = await sendNext(pass);
        if (step === EMPTY) return { done: true };
        if (step !== SENT) return step;
      }
    } catch (error) {
      return stopped(SYNC_PHASE.Send, null, SYNC_CLASS.LocalFailure, errorDetail(error));
    }
  };

  return { syncOnce, batchesSent: () => sent };
};
