import { MESSAGE_KEY } from '@tally/shared/i18n';

import { createSqliteReadModel } from '../db/sqlite-read-model';
import { projectInto, refreshPending } from '../store/store-writes';
import { showToast, TOAST_KIND } from '../store/toast-store';
import { createApplyCommandsTransport } from './apply-commands-transport';
import { createDeviceRegistrar, flushAsRegistered } from './device-registration';
import { joinRunning } from './join-running';
import { createOutboxSender, type FlushResult, SENDER_FAILURE } from './outbox-sender';
import { repairRefused, type RepairResult } from './repair-refused';
import { retryDeferred } from './retry-deferred';
import { type ReportSyncError, SYNC_ERROR_KIND } from './report-sync-error';
import type { SyncEngineDeps } from './sync-engine-deps';

// The engine's flush: register the device (once per user), send the outbox, then repair
// whatever the server refused (this time or before): rows back to the server's, then one
// toast each; then the deferred server rows are fetched again. A repair that fails fails
// the flush, so the scheduler retries it. Every failed flush is reported once (a device that
// cannot register under its own kind).

/** Refusal repair, then deferred rows; `repaired` = refusals repaired + deferred rows written. */
const repairerOf = (deps: SyncEngineDeps, report: ReportSyncError) =>
  joinRunning(async (): Promise<RepairResult> => {
    const { db } = deps;
    const { selectByIds } = deps.gateway;
    const repaired = await repairRefused({
      db,
      selectByIds,
      onRepaired: ({ commandId }) => {
        const message = { key: MESSAGE_KEY.ToastCommandRefused };
        showToast(deps.toasts, { id: commandId, kind: TOAST_KIND.Refusal, message });
      },
      report,
    });
    if (!repaired.ok) return repaired;
    const deferred = await retryDeferred({ db, selectByIds, report });
    if (!deferred.ok) return deferred;
    return { ok: true, repaired: repaired.repaired + deferred.written };
  });

const afterRepair = (
  deps: SyncEngineDeps,
  flushed: FlushResult,
  repaired: RepairResult,
): FlushResult => {
  if (repaired.ok && repaired.repaired > 0) {
    projectInto(deps.store, createSqliteReadModel(deps.db, deps.userId), { history: true });
    refreshPending(deps.store, deps.db);
  }
  if (repaired.ok || !flushed.ok) return flushed;
  return { ok: false, failure: SENDER_FAILURE.Repair, detail: repaired.detail };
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
  });
  const send = flushAsRegistered(registrar, sender.flush);
  const repair = repairerOf(deps, report);
  return async () => {
    const result = afterRepair(deps, await send(), await repair());
    if (!result.ok) {
      const unregistered = result.failure === SENDER_FAILURE.Unregistered;
      const kind = unregistered ? SYNC_ERROR_KIND.DeviceRegistration : SYNC_ERROR_KIND.Flush;
      report(kind, `${result.failure}: ${result.detail}`);
    }
    return result;
  };
};
