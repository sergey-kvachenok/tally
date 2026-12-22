import type { Clock } from '@tally/shared/commands';
import type { Locale } from '@tally/shared/model';

import { readCatalog, type ShippedCatalog, storeShippedCatalog } from '../db/catalog-store';
import type { LocalDb } from '../db/local-db';
import { countOutbox } from '../db/outbox';
import { ensureSyncMeta, readSyncMeta, SYNC_META_KEY } from '../db/sync-meta';
import type { AppStore } from '../store/app-store';
import type { Dispatch } from '../store/dispatch-types';
import type { GestureRunner } from '../store/gesture';
import { showCatalog, type ShownCatalogStore } from '../store/shown-catalog-store';
import { patchSync, refreshPending } from '../store/store-writes';
import type { ToastStore } from '../store/toast-store';
import { createBinding } from '../sync/account-binding';
import type { ServerClient } from '../sync/create-supabase-client';
import { reportingOf, SYNC_CLASS, SYNC_STOP } from '../sync/outcome-class';
import type { ReportSyncError } from '../sync/report-sync-error';
import { createSyncEngine, type SyncEngine } from '../sync/sync-engine';
import { createSync, type SyncOnce } from '../sync/sync-pass';
import { createCatalogRefresh } from './catalog-refresh';
import type { Timers } from './system-timers';
import { ensureFirstSettings } from './first-settings';
import { createOwnerParts } from './owner-parts';
import { createRefusalActions, type RefusalActions } from './refusal-actions';

// The runtime of a phone, with an account or before it, assembled from what it is given (the app's
// own database, client, clock, ids and timers in start-runtime.ts; test ones elsewhere), so the same
// assembly runs on the device and against the server's SQL in tests. Its start asks nothing of the
// network: while the phone has no account its rows belong to a provisional owner, an id made here
// that never leaves the phone. It writes the first settings row and its registration seed when the
// phone has none, and the shipped catalog when the phone's is older or missing; it projects the store,
// reads the catalog for the screens,
// reports a refused command still waiting from an earlier run (the plaque shows it), and makes the
// dispatcher, the gesture runner, the sync, the fetch of the catalog and the user's actions on a
// refused change. The binding to the account happens inside a sync pass; what works for
// the owner (owner-parts.ts) is made anew in the same turn as the rewrite, before anything is sent.

export type RuntimeDeps = {
  readonly db: LocalDb;
  readonly store: AppStore;
  readonly toasts: ToastStore;
  /** The catalog the screens read. */
  readonly shownCatalog: ShownCatalogStore;
  readonly client: ServerClient;
  readonly deviceId: string;
  readonly locale: Locale;
  /** The exercise catalog the app ships with. */
  readonly shippedCatalog: ShippedCatalog;
  readonly clock: Clock;
  readonly newId: () => string;
  readonly timers: Timers;
  readonly report: ReportSyncError;
  /** Names the phone's user to the error reports: once, when there is one, never a provisional id. */
  readonly nameUser: (userId: string) => void;
  /** Whether the app is in the foreground: nothing is sent and no pass starts outside it. */
  readonly isActive: () => boolean;
};

export type Runtime = {
  /** Dispatch and gesture work for the phone's owner of the moment; both keep their identity. */
  readonly dispatch: Dispatch;
  readonly gesture: GestureRunner;
  /** When passes run: the app's own way to sync. */
  readonly sync: SyncEngine;
  /** What the user decides about a refused change. */
  readonly refusal: RefusalActions;
  /** The one pass the engine runs, for a test that drives passes itself instead of the engine. */
  readonly syncOnce: SyncOnce;
};

export const createRuntime = (deps: RuntimeDeps): Runtime => {
  const { db, store, client, timers, isActive } = deps;
  const storedUserId = readSyncMeta(db, SYNC_META_KEY.UserId);
  const ownerId = storedUserId ?? ensureSyncMeta(db, SYNC_META_KEY.ProvisionalOwnerId, deps.newId);
  ensureFirstSettings(db, ownerId, deps.locale, deps.clock);
  storeShippedCatalog(db, deps.shippedCatalog);
  const showStoredCatalog = (): void => {
    showCatalog(deps.shownCatalog, readCatalog(db));
  };
  showStoredCatalog();
  const parts = createOwnerParts(deps, ownerId, () => {
    engine.wake();
  });
  let isNamed = false;
  const onBound = (userId: string): void => {
    // First: whatever throws after it, a dispatch works for the account the rows already belong to.
    parts.workFor(userId);
    if (!isNamed) deps.nameUser(userId);
    isNamed = true;
  };
  if (storedUserId === null) parts.workFor(ownerId);
  else onBound(storedUserId);
  const { refused } = countOutbox(db);
  if (refused > 0) {
    const { kind } = reportingOf(SYNC_CLASS.RuleRefusal, null);
    deps.report(kind, `${String(refused)} refused commands wait for the user`);
  }
  // Made once, before the phone has an account: neither the batch limit nor an incident of the
  // binding is lost when it gets one.
  const call = { client, timers, isActive };
  const passes = createSync({
    db,
    ensureBound: createBinding({ db, ...call, onBound }),
    call,
    deviceId: deps.deviceId,
    report: deps.report,
    onOutboxChanged: () => {
      refreshPending(store, db);
    },
  });
  const syncOnce: SyncOnce = async (onProgress) => {
    refusal.onPassStarted();
    const result = await passes.syncOnce(onProgress);
    // A pass that only paused with the app says nothing new about the sending.
    if (result.done || result.stop !== SYNC_STOP.Paused) {
      patchSync(store, { isStalled: !result.done });
    }
    if (result.done) patchSync(store, { isSessionLost: false });
    else if (result.cls === SYNC_CLASS.AuthLost) patchSync(store, { isSessionLost: true });
    return result;
  };
  const catalog = createCatalogRefresh({
    db,
    call,
    report: deps.report,
    onChanged: showStoredCatalog,
  });
  const engine = createSyncEngine({
    runPass: async (onProgress) => {
      const result = await syncOnce(onProgress);
      // After the sending, by the account the pass may just have bound, and never waited for. A pass
      // that stopped on the way to the server would only fail here again; a refused change is not that.
      if (result.done || result.cls === SYNC_CLASS.RuleRefusal) void catalog.run();
      return result;
    },
    timers,
    isActive,
  });
  const sync: SyncEngine = {
    ...engine,
    resume: () => {
      catalog.ask();
      engine.resume();
    },
  };
  const refusal = createRefusalActions({
    db,
    store,
    toasts: deps.toasts,
    call,
    newId: deps.newId,
    report: deps.report,
    batchesSent: passes.batchesSent,
    showRows: parts.show,
    resume: engine.resume,
  });
  return { dispatch: parts.dispatch, gesture: parts.gesture, sync, refusal, syncOnce };
};
