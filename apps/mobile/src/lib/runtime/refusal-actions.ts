import { discardedMessage, MESSAGE_KEY, type MessageKey } from '@tally/shared/i18n';
import { UNDO_WINDOW_MS } from '@tally/shared/model';

import type { LocalDb } from '../db/local-db';
import { readSyncMeta, SYNC_META_KEY } from '../db/sync-meta';
import { errorDetail } from '../errors/error-detail';
import type { AppStore } from '../store/app-store';
import { patchSync } from '../store/store-writes';
import { showToast, TOAST_KIND, type ToastStore } from '../store/toast-store';
import { discardRefused, type DiscardResult } from '../sync/discard-refused';
import { isFailure, reportingOf, type StopClass, SYNC_CLASS } from '../sync/outcome-class';
import { type ReportSyncError, SYNC_ERROR_KIND } from '../sync/report-sync-error';
import { retryRefused } from '../sync/retry-refused';
import type { ServerCallDeps } from '../sync/server-call';
import type { SyncEngine } from '../sync/sync-engine';

// The user's decision about a refused change (decisions/offline.md, "The user decides about a
// refusal"): what the taps on the plaque and on «Отменить» do around the writes of the sync layer.
// Each shows what the phone holds now and starts the sending; only a discard whose «Отменить» a
// sending would spoil leaves the queue held for as long as «Отменить» is offered. Nothing here throws
// or rejects.

export type RefusalActions = {
  /** «Повторить». */
  readonly retry: () => void;
  /** «Убрать»; settles once the server's copies are written or the failure is said. */
  readonly discard: () => Promise<void>;
  /**
   * A pass started, whatever started it: it decides when the next one runs, so a sending that waits
   * for the end of «Отменить» is dropped.
   */
  readonly onPassStarted: () => void;
  /** The runtime stops: nothing decided starts a sending any more. */
  readonly stop: () => void;
};

type RefusalDeps = {
  readonly db: LocalDb;
  readonly store: AppStore;
  readonly toasts: ToastStore;
  readonly call: Omit<ServerCallDeps, 'userId'>;
  readonly newId: () => string;
  readonly report: ReportSyncError;
  readonly batchesSent: () => number;
  /** Projects the phone's rows and the counts of its queue into the store. */
  readonly showRows: () => void;
  /** Starts a pass at once, whatever held the last one. */
  readonly resume: SyncEngine['resume'];
};

export const createRefusalActions = (deps: RefusalDeps): RefusalActions => {
  const { db, store, toasts, report } = deps;
  const { timers } = deps.call;
  let isDiscarding = false;
  let isStopped = false;
  /** The end of the hold for an «Отменить»: one, dropped by a decision or a pass before it. */
  let holdEnd: { readonly handle: unknown } | null = null;
  const dropHoldEnd = (): void => {
    if (holdEnd !== null) timers.clear(holdEnd.handle);
    holdEnd = null;
  };
  const resumeSync = (): void => {
    dropHoldEnd();
    if (!isStopped) deps.resume();
  };
  /**
   * Nothing is sent while «Отменить» is offered: the pass that found the refusal left the queue held,
   * and only a resume ends that. The app's return to the foreground is one too.
   */
  const holdForUndo = (): void => {
    dropHoldEnd();
    if (isStopped) return;
    holdEnd = { handle: timers.set(resumeSync, UNDO_WINDOW_MS) };
  };

  const say = (id: string, key: MessageKey): void => {
    showToast(toasts, { id, kind: TOAST_KIND.Refusal, message: { key } });
  };
  const fail = (key: MessageKey, cls: StopClass | null, detail: string): void => {
    say('refusal-failed', key);
    if (cls === null || !isFailure(cls)) return;
    if (cls === SYNC_CLASS.AuthLost) patchSync(store, { isSessionLost: true });
    // No network is no fault, and the user has been told.
    if (cls !== SYNC_CLASS.Network) report(reportingOf(cls, null).kind, detail);
  };
  /** Runs `write`; what SQLite throws rolled it back, and is said like any other failure. */
  const settle = <T>(key: MessageKey, write: () => T): T | null => {
    try {
      return write();
    } catch (error) {
      fail(key, SYNC_CLASS.LocalFailure, errorDetail(error));
      return null;
    }
  };
  /**
   * What was decided is shown, and `next` says when the sending starts. The line of the changes that
   * waited before it stays until a pass sends them all; where none waited, the decision itself shows
   * none (requirements 8).
   */
  const goOn = (next: () => void = resumeSync): void => {
    const { pending } = store.getState().sync;
    try {
      store.batch(() => {
        deps.showRows();
        if (pending === 0) patchSync(store, { isStalled: false });
      });
    } catch (error) {
      // What was decided is written; the next pass reads the counts again.
      report(SYNC_ERROR_KIND.Local, `decided, not shown: ${errorDetail(error)}`);
    }
    next();
  };

  const undoOnce = (undo: () => boolean): (() => void) => {
    let isUsed = false;
    return () => {
      if (isUsed) return;
      isUsed = true;
      const done = settle(MESSAGE_KEY.ToastUndoFailed, undo);
      if (done === false) say('refusal-undo', MESSAGE_KEY.ToastUndoFailed);
      if (done === true) goOn();
      else if (holdEnd !== null) resumeSync();
    };
  };

  const show = (result: DiscardResult): void => {
    if (!result.ok) {
      fail(MESSAGE_KEY.ToastDiscardFailed, result.cls, result.detail);
      return;
    }
    if (result.count === 0) return;
    // Before the store: this toast takes the place of an older one, whose inverse may still hold
    // the discarded value.
    showToast(toasts, {
      id: deps.newId(),
      kind: TOAST_KIND.Discarded,
      message: discardedMessage(result.count),
      undo: undoOnce(result.undo),
    });
    goOn(result.isUndoneBySending ? holdForUndo : resumeSync);
  };

  return {
    retry: () => {
      const result = settle(MESSAGE_KEY.ToastGestureFailed, () => retryRefused(db, deps.newId));
      if (result === null) return;
      if (!result.ok) fail(MESSAGE_KEY.ToastGestureFailed, SYNC_CLASS.LocalCorrupt, result.detail);
      else if (result.count > 0) goOn();
    },
    discard: async () => {
      if (isDiscarding) return;
      isDiscarding = true;
      try {
        // A phone with a refused change has an account: a server refused it.
        const userId = readSyncMeta(db, SYNC_META_KEY.UserId);
        if (userId === null) return;
        const call = { ...deps.call, userId };
        show(await discardRefused({ db, call, batchesSent: deps.batchesSent }));
      } catch (error) {
        fail(MESSAGE_KEY.ToastDiscardFailed, SYNC_CLASS.LocalFailure, errorDetail(error));
      } finally {
        isDiscarding = false;
      }
    },
    onPassStarted: dropHoldEnd,
    stop: () => {
      isStopped = true;
      dropHoldEnd();
    },
  };
};
