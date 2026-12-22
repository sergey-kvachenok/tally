import type { Clock } from '@tally/shared/commands';

import type { LocalDb } from '../db/local-db';
import { createSqliteReadModel } from '../db/sqlite-read-model';
import type { AppStore } from '../store/app-store';
import { createDispatcher } from '../store/dispatch';
import type { Dispatch } from '../store/dispatch-types';
import { createGestureRunner, type GestureRunner } from '../store/gesture';
import { projectInto, refreshPending } from '../store/store-writes';
import type { ToastStore } from '../store/toast-store';
import type { ReportSyncError } from '../sync/report-sync-error';

// What works on the rows of the phone's owner: the dispatcher, the gesture runner and the store's
// projection. The owner changes once, when a phone gets its account (create-runtime.ts): they are
// made anew for it, behind a dispatch and a gesture whose identity stays.

type OwnerPartsDeps = {
  readonly db: LocalDb;
  readonly store: AppStore;
  readonly toasts: ToastStore;
  readonly deviceId: string;
  readonly clock: Clock;
  readonly newId: () => string;
  readonly report: ReportSyncError;
};

type OwnerParts = {
  readonly dispatch: Dispatch;
  readonly gesture: GestureRunner;
  /**
   * Works on the rows of `ownerId` from now on and shows them. A repeat does nothing, unless an
   * earlier showing threw: then it shows them.
   */
  readonly workFor: (ownerId: string) => void;
  /** Shows the owner's rows and the queue's counts after a write that came from no command. */
  readonly show: () => void;
};

export const createOwnerParts = (
  deps: OwnerPartsDeps,
  firstOwnerId: string,
  onEnqueued: () => void,
): OwnerParts => {
  const { db, store, toasts, deviceId, clock, newId, report } = deps;
  const partsOf = (userId: string) => ({
    ownerId: userId,
    dispatch: createDispatcher({
      db,
      store,
      toasts,
      userId,
      deviceId,
      clock,
      newId,
      onEnqueued,
      reportError: report,
    }),
    gesture: createGestureRunner({ db, store, toasts, userId }),
  });
  let current = partsOf(firstOwnerId);
  let isShown = false;
  const show = (): void => {
    projectInto(store, createSqliteReadModel(db, current.ownerId));
    refreshPending(store, db);
  };
  return {
    dispatch: (input, options) => current.dispatch(input, options),
    gesture: (fn) => current.gesture(fn),
    workFor: (ownerId) => {
      if (current.ownerId !== ownerId) {
        current = partsOf(ownerId);
        isShown = false;
      }
      if (isShown) return;
      show();
      isShown = true;
    },
    show,
  };
};
