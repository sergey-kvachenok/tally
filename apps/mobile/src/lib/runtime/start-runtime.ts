import { openLocalDb } from '../db/open-local-db';
import { createSqliteReadModel } from '../db/sqlite-read-model';
import { ensureSyncMeta, SYNC_META_KEY } from '../db/sync-meta';
import { refreshLocale } from '../i18n/use-messages';
import { appStore } from '../store/app-store';
import { createDispatcher } from '../store/dispatch';
import { registerDispatcher } from '../store/dispatcher-registry';
import { createGestureRunner } from '../store/gesture';
import { newUuid } from '../store/new-uuid';
import { projectInto, refreshPending } from '../store/store-writes';
import { toastStore } from '../store/toast-store';
import { ensureSession } from '../sync/session';
import { getSupabase } from '../sync/supabase-client';
import { systemClock } from './system-clock';
import { SYSTEM_TIMERS } from './system-timers';
import { watchForeground } from './watch-foreground';

// App bootstrap: database, device id, the phone's user, the store and the dispatcher. Runs
// once per process. Its one await is the session, whose auth calls settle within the request
// deadline (session.ts), so the start always settles. Nothing is sent to the server yet: the
// outbox only fills.

export type RuntimeResult =
  | { readonly ok: true; readonly userId: string; readonly stop: () => void }
  | { readonly ok: false; readonly detail: string };

const start = async (): Promise<RuntimeResult> => {
  const db = openLocalDb();
  const deviceId = ensureSyncMeta(db, SYNC_META_KEY.DeviceId, newUuid);
  const session = await ensureSession(getSupabase().auth, db, SYSTEM_TIMERS);
  if (!session.ok) return session;
  const { userId } = session;
  const base = { db, store: appStore, toasts: toastStore, userId };
  projectInto(appStore, createSqliteReadModel(db, userId));
  refreshPending(appStore, db);
  registerDispatcher(
    createDispatcher({ ...base, deviceId, clock: systemClock, newId: newUuid }),
    createGestureRunner(base),
  );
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
      detail: error instanceof Error ? error.message : String(error),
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
