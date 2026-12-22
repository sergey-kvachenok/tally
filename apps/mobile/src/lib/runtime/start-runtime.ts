import { openLocalDb } from '../db/open-local-db';
import { ensureSyncMeta, SYNC_META_KEY } from '../db/sync-meta';
import { errorDetail } from '../errors/error-detail';
import { detectLocale, refreshLocale } from '../i18n/use-messages';
import { appStore } from '../store/app-store';
import { registerDispatcher } from '../store/dispatcher-registry';
import { newUuid } from '../store/new-uuid';
import { toastStore } from '../store/toast-store';
import { appSyncErrorReporter } from '../sync/report-sync-error';
import { ensureSession } from '../sync/session';
import { getSupabase } from '../sync/supabase-client';
import { createRuntime } from './create-runtime';
import { systemClock } from './system-clock';
import { SYSTEM_TIMERS } from './system-timers';
import { isAppActive, watchForeground } from './watch-foreground';

// App bootstrap: database, device id, the phone's user, then the runtime (create-runtime.ts)
// over the device's own database, client, clock, ids and timers. Runs once per process. Its one
// await is the session, whose auth calls settle within the request deadline (session.ts), so the
// start always settles. Nothing triggers a sync pass yet (step 2v, part B): the outbox only fills.

export type RuntimeResult =
  | { readonly ok: true; readonly userId: string; readonly stop: () => void }
  | { readonly ok: false; readonly detail: string };

const start = async (): Promise<RuntimeResult> => {
  const db = openLocalDb();
  const deviceId = ensureSyncMeta(db, SYNC_META_KEY.DeviceId, newUuid);
  const session = await ensureSession(getSupabase().auth, db, SYSTEM_TIMERS);
  if (!session.ok) return session;
  const { userId } = session;
  const runtime = createRuntime({
    db,
    store: appStore,
    toasts: toastStore,
    client: getSupabase(),
    userId,
    deviceId,
    locale: detectLocale(),
    clock: systemClock,
    newId: newUuid,
    timers: SYSTEM_TIMERS,
    report: appSyncErrorReporter,
    isActive: isAppActive,
  });
  registerDispatcher(runtime.dispatch, runtime.gesture);
  // The language is read again when the app returns (settings may have changed meanwhile).
  const stopWatching = watchForeground(refreshLocale);
  return {
    ok: true,
    userId,
    stop: () => {
      stopWatching();
      registerDispatcher(null);
    },
  };
};

let started: Promise<RuntimeResult> | null = null;
let failed = false;

/** Starts the runtime once; later calls share the first start. Never rejects. */
export const startRuntimeOnce = (): Promise<RuntimeResult> => {
  started ??= start()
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
