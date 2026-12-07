import { MESSAGE_KEY } from '@tally/shared/i18n';

import { releaseQuarantine } from '../db/outbox-quarantine';
import { createSqliteReadModel } from '../db/sqlite-read-model';
import { projectInto, refreshPending } from '../store/store-writes';
import { showToast, TOAST_KIND } from '../store/toast-store';
import { discardQuarantine } from './discard-quarantine';
import { joinRunning } from './join-running';
import { type QuarantineSnapshot, restoreSnapshot } from './quarantine-snapshot';
import { type ReportSyncError, SYNC_ERROR_KIND } from './report-sync-error';
import type { SyncEngineDeps } from './sync-engine-deps';

// The banner's two buttons over the quarantine (decisions/offline.md). They are sync-queue
// gestures, not vocabulary commands: they never enter the outbox and nothing can send them.
// "Retry" clears every refusal mark and sends the outbox now, in order. "Discard" puts the
// rows back to the server's copies and removes the commands, then offers the standard
// 5-second "Undo", which restores the quarantine exactly (rows and outbox entries).

export type QuarantineActions = {
  readonly retry: () => void;
  /** Never rejects; a failure is reported and said in a toast. */
  readonly discard: () => Promise<void>;
};

const messageOf = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

/** The store after rows and counts changed under it. */
const reproject = (deps: SyncEngineDeps): void => {
  projectInto(deps.store, createSqliteReadModel(deps.db, deps.userId), { history: true });
  refreshPending(deps.store, deps.db);
};

const restoreOf =
  (deps: SyncEngineDeps, report: ReportSyncError, snapshot: QuarantineSnapshot) => (): void => {
    const restored = restoreSnapshot(deps.db, snapshot, report);
    reproject(deps);
    if (restored.ok) return;
    report(SYNC_ERROR_KIND.Quarantine, `undo of discard: ${restored.detail}`);
    const message = { key: MESSAGE_KEY.ToastUndoFailed };
    showToast(deps.toasts, { id: 'discard-undo-failed', kind: TOAST_KIND.Refusal, message });
  };

/** One discard: the server's copies, or nothing and a toast that says so. Never rejects. */
const discardWithUndo = async (
  deps: SyncEngineDeps,
  report: ReportSyncError,
  hasSession: () => Promise<boolean>,
): Promise<void> => {
  const { db } = deps;
  const result = (await hasSession())
    ? await discardQuarantine({ db, selectByIds: deps.gateway.selectByIds, report })
    : { ok: false as const, detail: 'no session for the stored user' };
  if (!result.ok) {
    report(SYNC_ERROR_KIND.Quarantine, `discard: ${result.detail}`);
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

export const createQuarantineActions = (
  deps: SyncEngineDeps,
  report: ReportSyncError,
  sendNow: () => void,
  /** Whether the stored user's session is there (without it the server shows no rows). */
  hasSession: () => Promise<boolean>,
): QuarantineActions => {
  // A "Retry" while a discard runs would send what the discard is about to remove.
  let discarding = false;
  const retry = (): void => {
    if (discarding) return;
    try {
      releaseQuarantine(deps.db);
      refreshPending(deps.store, deps.db);
      sendNow();
    } catch (error) {
      report(SYNC_ERROR_KIND.Quarantine, `retry: ${messageOf(error)}`);
    }
  };
  const discard = joinRunning(async (): Promise<void> => {
    discarding = true;
    try {
      await discardWithUndo(deps, report, hasSession);
    } finally {
      discarding = false;
    }
  });
  return { retry, discard };
};
