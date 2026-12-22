import type { Clock } from '@tally/shared/commands';
import type { Locale } from '@tally/shared/model';

import type { LocalDb } from '../db/local-db';
import { countOutbox } from '../db/outbox';
import { createSqliteReadModel } from '../db/sqlite-read-model';
import type { AppStore } from '../store/app-store';
import { createDispatcher } from '../store/dispatch';
import type { Dispatch } from '../store/dispatch-types';
import { createGestureRunner, type GestureRunner } from '../store/gesture';
import { projectInto, refreshPending } from '../store/store-writes';
import type { ToastStore } from '../store/toast-store';
import type { ServerClient } from '../sync/create-supabase-client';
import { reportingOf, SYNC_CLASS } from '../sync/outcome-class';
import type { ReportSyncError } from '../sync/report-sync-error';
import { createSync, type SyncPassResult } from '../sync/sync-pass';
import type { Timers } from './system-timers';
import { ensureFirstSettings } from './first-settings';

// The runtime of a phone bound to its user, assembled from what it is given (the app's own
// database, client, clock, ids and timers in start-runtime.ts; test ones elsewhere), so the
// same assembly runs on the device and against the server's SQL in tests. It writes the first
// settings row and its registration seed when the phone has none, projects the store, reports a
// refused command still waiting from an earlier run (the banner is step 5), and makes the
// dispatcher, the gesture runner and the sync pass. What triggers a pass is not its concern.

export type RuntimeDeps = {
  readonly db: LocalDb;
  readonly store: AppStore;
  readonly toasts: ToastStore;
  readonly client: ServerClient;
  readonly userId: string;
  readonly deviceId: string;
  readonly locale: Locale;
  readonly clock: Clock;
  readonly newId: () => string;
  readonly timers: Timers;
  readonly report: ReportSyncError;
  /** Whether the app is in the foreground (ServerCallDeps). */
  readonly isActive: () => boolean;
};

export type Runtime = {
  readonly dispatch: Dispatch;
  readonly gesture: GestureRunner;
  readonly syncOnce: () => Promise<SyncPassResult>;
};

export const createRuntime = (deps: RuntimeDeps): Runtime => {
  const { db, store, toasts, userId } = deps;
  ensureFirstSettings(db, userId, deps.locale, deps.clock);
  projectInto(store, createSqliteReadModel(db, userId));
  refreshPending(store, db);
  const { refused } = countOutbox(db);
  if (refused > 0) {
    const { kind } = reportingOf(SYNC_CLASS.RuleRefusal, null);
    deps.report(kind, `${String(refused)} refused commands wait for the user`);
  }
  const dispatch = createDispatcher({
    db,
    store,
    toasts,
    userId,
    deviceId: deps.deviceId,
    clock: deps.clock,
    newId: deps.newId,
    reportError: deps.report,
  });
  const { syncOnce } = createSync({
    db,
    call: { client: deps.client, userId, timers: deps.timers, isActive: deps.isActive },
    deviceId: deps.deviceId,
    report: deps.report,
    onOutboxChanged: () => {
      refreshPending(store, db);
    },
  });
  return { dispatch, gesture: createGestureRunner({ db, store, toasts, userId }), syncOnce };
};
