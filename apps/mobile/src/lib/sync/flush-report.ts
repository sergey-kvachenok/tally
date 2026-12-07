import { patchSync } from '../store/store-writes';
import { SAVE_RETRY_ALERT_ATTEMPTS } from './constants';
import { type FlushResult, SENDER_FAILURE } from './outbox-sender';
import { type ReportSyncError, SYNC_ERROR_KIND } from './report-sync-error';
import type { SyncEngineDeps } from './sync-engine-deps';

// What a failed flush tells the user and the error sink (decisions/offline.md), so a queue
// that keeps failing never floods either. A failed send is not reported per flush: the
// command the queue waits on is reported once, when it reaches SAVE_RETRY_ALERT_ATTEMPTS
// failed sends, and from then on the store's `retrying` is on, unless it is telemetry
// (nothing of the user's waits). A flush that failed before sending anything (registration,
// a local error, deferred rows) is reported once per run of that failure; a flush that goes
// through ends every run and turns `retrying` off.

export const createFlushReport = (
  deps: Pick<SyncEngineDeps, 'store'>,
  report: ReportSyncError,
): ((result: FlushResult) => void) => {
  let unsent: string | null = null;
  return (result) => {
    if (result.ok) {
      unsent = null;
      patchSync(deps.store, { retrying: false });
      return;
    }
    const { waiting } = result;
    if (waiting === undefined) {
      if (unsent === result.failure) return;
      unsent = result.failure;
      const unregistered = result.failure === SENDER_FAILURE.Unregistered;
      const kind = unregistered ? SYNC_ERROR_KIND.DeviceRegistration : SYNC_ERROR_KIND.Flush;
      report(kind, `${result.failure}: ${result.detail}`);
      return;
    }
    const stuck = waiting.attempts >= SAVE_RETRY_ALERT_ATTEMPTS;
    patchSync(deps.store, { retrying: stuck && !waiting.telemetry });
    if (waiting.attempts === SAVE_RETRY_ALERT_ATTEMPTS) {
      const detail = `${String(waiting.attempts)} sends failed: ${result.failure}: ${result.detail}`;
      report(SYNC_ERROR_KIND.SaveStuck, detail);
    }
  };
};
