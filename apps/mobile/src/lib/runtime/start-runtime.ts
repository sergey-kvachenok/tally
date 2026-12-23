import { openLocalDb } from '../db/open-local-db';
import { SHIPPED_CATALOG } from '../db/shipped-catalog';
import { ensureSyncMeta, SYNC_META_KEY } from '../db/sync-meta';
import { errorDetail } from '../errors/error-detail';
import { identifyUser } from '../errors/error-sink';
import { detectLocale, refreshLocale } from '../i18n/use-messages';
import { watchNetwork } from '../network/watch-network';
import { appStore } from '../store/app-store';
import { registerDispatcher } from '../store/dispatcher-registry';
import { newUuid } from '../store/new-uuid';
import { shownCatalogStore } from '../store/shown-catalog-store';
import { patchSync } from '../store/store-writes';
import { toastStore } from '../store/toast-store';
import { appSyncErrorReporter } from '../sync/report-sync-error';
import { getSupabase } from '../sync/supabase-client';
import { createRuntime } from './create-runtime';
import { registerRefusalActions } from './refusal-registry';
import { systemClock } from './system-clock';
import { SYSTEM_TIMERS } from './system-timers';
import { isAppActive, watchActivity } from './watch-activity';

// App bootstrap: database, device id, then the runtime (create-runtime.ts) over the device's own
// database, client, clock, ids and timers. Runs once per process and waits for nothing: the account
// and every request belong to the sync, which starts here and follows the app's activity.

export type RuntimeResult =
  | { readonly ok: true; readonly stop: () => void }
  | { readonly ok: false; readonly detail: string };

const start = (): RuntimeResult => {
  const db = openLocalDb();
  const { dispatch, gesture, sync, refusal } = createRuntime({
    db,
    store: appStore,
    toasts: toastStore,
    shownCatalog: shownCatalogStore,
    client: getSupabase(),
    deviceId: ensureSyncMeta(db, SYNC_META_KEY.DeviceId, newUuid),
    locale: detectLocale(),
    shippedCatalog: SHIPPED_CATALOG,
    clock: systemClock,
    newId: newUuid,
    timers: SYSTEM_TIMERS,
    report: appSyncErrorReporter,
    nameUser: identifyUser,
    isActive: isAppActive,
  });
  registerDispatcher(dispatch, gesture);
  registerRefusalActions(refusal);
  const network = watchNetwork((isOnline) => {
    patchSync(appStore, { isOnline });
  });
  const stopWatching = watchActivity({
    onForeground: () => {
      sync.resume();
      network.refresh();
      // The phone's language is read again when the app returns: it may have changed meanwhile.
      refreshLocale();
    },
    onBackground: sync.pause,
  });
  sync.resume();
  return {
    ok: true,
    stop: () => {
      stopWatching();
      network.stop();
      refusal.stop();
      sync.pause();
      registerDispatcher(null);
      registerRefusalActions(null);
    },
  };
};

let started: Promise<RuntimeResult> | null = null;
let failed = false;

/** Starts the runtime once; later calls share the first start. Never rejects. */
export const startRuntimeOnce = (): Promise<RuntimeResult> => {
  started ??= Promise.resolve()
    .then(start)
    .catch((error: unknown) => ({
      ok: false as const,
      detail: errorDetail(error),
    }))
    .then((result) => {
      failed = !result.ok;
      return result;
    });
  return started;
};

/** "Try again" after a failed start: starts anew; a running or pending start is shared. */
export const retryRuntimeStart = (): Promise<RuntimeResult> => {
  if (failed) {
    started = null;
    failed = false;
  }
  return startRuntimeOnce();
};
