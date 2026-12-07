import { createSqliteReadModel } from '../db/sqlite-read-model';
import { patchSync, projectInto, refreshPending } from '../store/store-writes';
import { createApplyCommandsTransport } from './apply-commands-transport';
import { SAVE_RETRY_ALERT_ATTEMPTS } from './constants';
import { createDeviceRegistrar, flushAsRegistered } from './device-registration';
import { joinRunning } from './join-running';
import { createOutboxSender, type FlushResult, SENDER_FAILURE } from './outbox-sender';
import { retryDeferred, type RetryDeferredResult } from './retry-deferred';
import { type ReportSyncError, SYNC_ERROR_KIND } from './report-sync-error';
import type { SyncEngineDeps } from './sync-engine-deps';

// The engine's flush: register the device (once per user), send the outbox, then fetch the
// deferred server rows again. Nothing is repaired on a server answer: rule refusals wait in
// the quarantine for the user (quarantine-actions.ts). A deferred fetch that fails fails the
// flush, so the scheduler retries it. Every failed flush is reported (a device that cannot
// register under its own kind); a head command that keeps failing turns the "cannot save
// right now, retrying" state on and is reported once more, when it reaches the limit.

const afterDeferred = (
  deps: SyncEngineDeps,
  flushed: FlushResult,
  deferred: RetryDeferredResult,
): FlushResult => {
  if (deferred.ok && deferred.written > 0) {
    projectInto(deps.store, createSqliteReadModel(deps.db, deps.userId), { history: true });
    refreshPending(deps.store, deps.db);
  }
  if (deferred.ok || !flushed.ok) return flushed;
  return { ok: false, failure: SENDER_FAILURE.Deferred, detail: deferred.detail };
};

/** The retrying state after a flush: on at the limit, off once a flush goes through. */
const noteAttempts = (deps: SyncEngineDeps, report: ReportSyncError, result: FlushResult): void => {
  if (result.ok) {
    patchSync(deps.store, { retrying: false });
    return;
  }
  const attempts = result.attempts ?? 0;
  if (attempts >= SAVE_RETRY_ALERT_ATTEMPTS) patchSync(deps.store, { retrying: true });
  if (attempts === SAVE_RETRY_ALERT_ATTEMPTS) {
    report(SYNC_ERROR_KIND.SaveStuck, `${String(attempts)} sends failed: ${result.detail}`);
  }
};

export const createEngineFlush = (
  deps: SyncEngineDeps,
  report: ReportSyncError,
): (() => Promise<FlushResult>) => {
  const registrar = createDeviceRegistrar(deps);
  const sender = createOutboxSender({
    db: deps.db,
    send: createApplyCommandsTransport(deps.gateway.invoke),
    shouldResend: registrar.shouldResend,
    onOutboxChanged: () => {
      refreshPending(deps.store, deps.db);
    },
    onDropped: ({ kind, commandId }, reason) => {
      report(SYNC_ERROR_KIND.DroppedRefusal, `${kind} ${commandId}: ${reason}`);
    },
  });
  const send = flushAsRegistered(registrar, sender.flush);
  const { db } = deps;
  const { selectByIds } = deps.gateway;
  const deferred = joinRunning(() => retryDeferred({ db, selectByIds, report }));
  return async () => {
    const result = afterDeferred(deps, await send(), await deferred());
    noteAttempts(deps, report, result);
    if (!result.ok) {
      const unregistered = result.failure === SENDER_FAILURE.Unregistered;
      const kind = unregistered ? SYNC_ERROR_KIND.DeviceRegistration : SYNC_ERROR_KIND.Flush;
      report(kind, `${result.failure}: ${result.detail}`);
    }
    return result;
  };
};
