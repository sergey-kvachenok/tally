import { MESSAGE_KEY } from '@tally/shared/i18n';

import { releaseRefused } from '../db/outbox-refused';
import { createSqliteReadModel } from '../db/sqlite-read-model';
import { projectInto, refreshPending } from '../store/store-writes';
import { showToast, TOAST_KIND } from '../store/toast-store';
import { discardRefused } from './discard-refused';
import { joinRunning } from './join-running';
import { type RefusedSnapshot, restoreSnapshot } from './refused-snapshot';
import { type ReportSyncError, SYNC_ERROR_KIND } from './report-sync-error';
import type { SyncEngineDeps } from './sync-engine-deps';

// The banner's two buttons over the refused commands (decisions/offline.md). They are sync-queue
// gestures, not vocabulary commands: they never enter the outbox and nothing can send them.
// "Retry" clears every refusal mark and sends the outbox now, in order. "Discard" puts the
// rows back to the server's copies and removes the commands, then offers the standard
// 5-second "Undo", which restores the refused commands exactly (rows and outbox entries).

export type RefusedActions = {
  readonly retry: () => void;
  /** Never rejects; a failure is reported and said in a toast. */
  readonly discard: () => Promise<void>;
};

const messageOf = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

/** The store after rows and counts changed under it. */
const reproject = (deps: SyncEngineDeps): void => {
  projectInto(deps.store, createSqliteReadModel(deps.db, deps.userId));
  refreshPending(deps.store, deps.db);
};

const restoreOf =
  (deps: SyncEngineDeps, report: ReportSyncError, snapshot: RefusedSnapshot) => (): void => {
    const restored = restoreSnapshot(deps.db, snapshot, report);
    reproject(deps);
    if (restored.ok) return;
    report(SYNC_ERROR_KIND.Refused, `undo of discard: ${restored.detail}`);
    const message = { key: MESSAGE_KEY.ToastUndoFailed };
    showToast(deps.toasts, { id: 'discard-undo-failed', kind: TOAST_KIND.Refusal, message });
  };

/** One discard: the server's copies, or nothing and a toast that says so. Never rejects. */
const discardWithUndo = async (deps: SyncEngineDeps, report: ReportSyncError): Promise<void> => {
  const { db } = deps;
  // Without the stored user's session the gateway refuses the selects: nothing changes.
  const result = await discardRefused({ db, selectByIds: deps.gateway.selectByIds, report });
  if (!result.ok) {
    report(SYNC_ERROR_KIND.Refused, `discard: ${result.detail}`);
    const message = { key: MESSAGE_KEY.ToastDiscardFailed };
    showToast(deps.toasts, { id: 'discard-failed', kind: TOAST_KIND.Info, message });
    return;
  }
  if (result.discarded === 0) return;
  reproject(deps);
  const id = `discard:${String(result.snapshot.outbox[0]?.command_id)}`;
  const restore = restoreOf(deps, report, result.snapshot);
  const message = { key: MESSAGE_KEY.ToastUnsavedDiscarded };
  showToast(deps.toasts, { id, kind: TOAST_KIND.Restore, message, restore });
};

export const createRefusedActions = (
  deps: SyncEngineDeps,
  report: ReportSyncError,
  sendNow: () => void,
): RefusedActions => {
  // A "Retry" while a discard runs would send what the discard is about to remove.
  let discarding = false;
  const retry = (): void => {
    if (discarding) return;
    try {
      releaseRefused(deps.db);
      refreshPending(deps.store, deps.db);
      sendNow();
    } catch (error) {
      report(SYNC_ERROR_KIND.Refused, `retry: ${messageOf(error)}`);
    }
  };
  const discard = joinRunning(async (): Promise<void> => {
    discarding = true;
    try {
      await discardWithUndo(deps, report);
    } finally {
      discarding = false;
    }
  });
  return { retry, discard };
};
