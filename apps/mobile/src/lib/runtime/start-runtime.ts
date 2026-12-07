import { selectExerciseOptions } from '../db/exercise-options';
import { registerExerciseOptions } from '../library/exercise-option';
import { openLocalDb } from '../db/open-local-db';
import { ensureSyncMeta, SYNC_META_KEY } from '../db/sync-meta';
import { appStore } from '../store/app-store';
import { createDispatcher } from '../store/dispatch';
import { createGestureRunner } from '../store/gesture';
import { registerDispatcher } from '../store/dispatcher-registry';
import { newUuid } from '../store/new-uuid';
import { toastStore } from '../store/toast-store';
import { checkSession, ensureSession, isSessionOf, watchSignedOut } from '../sync/session';
import { requireSession } from '../sync/session-gateway';
import { getSupabase } from '../sync/supabase-client';
import { createSupabaseGateway } from '../sync/supabase-gateway';
import { registerSyncActions } from '../sync/sync-actions';
import { startSyncEngine, type SyncEngine } from '../sync/sync-engine';
import { watchNetwork } from '../sync/watch-network';
import { readInstallInfo } from './install-info';
import { systemClock } from './system-clock';
import { watchBackground, watchForeground } from './watch-foreground';
import { uiEvents } from '../analytics/ui-event-log';
import { refreshLocale } from '../i18n/use-messages';

// App bootstrap: database, device id, session, dispatcher, sync (which registers the device
// before its first send). Runs once per process. A stored user without a session still
// starts: the data is on the phone, sync waits for the same session (sync/session.ts).

export type RuntimeResult =
  | { readonly ok: true; readonly userId: string; readonly stop: () => void }
  | { readonly ok: false; readonly detail: string };

const TIMERS = {
  set: (run: () => void, ms: number): unknown => setTimeout(run, ms),
  clear: (handle: unknown): void => {
    clearTimeout(handle as ReturnType<typeof setTimeout>);
  },
};

const start = async (): Promise<RuntimeResult> => {
  const db = openLocalDb();
  const deviceId = ensureSyncMeta(db, SYNC_META_KEY.DeviceId, newUuid);
  const client = getSupabase();
  const session = await ensureSession(client.auth, db);
  if (!session.ok) return session;
  const base = { db, store: appStore, toasts: toastStore, userId: session.userId, deviceId };
  registerExerciseOptions(() => selectExerciseOptions(db, session.userId));
  let engine: SyncEngine | null = null;
  registerDispatcher(
    createDispatcher({
      ...base,
      clock: systemClock,
      newId: newUuid,
      onEnqueued: () => engine?.requestSend(),
    }),
    createGestureRunner({ db, store: appStore, toasts: toastStore, userId: session.userId }),
  );
  engine = startSyncEngine({
    ...base,
    clock: systemClock,
    gateway: requireSession(createSupabaseGateway(client), () =>
      isSessionOf(client.auth, session.userId),
    ),
    install: readInstallInfo(),
    session: {
      initial: session.state,
      check: () => checkSession(client.auth, session.userId),
      watchSignedOut: (onSignedOut) => watchSignedOut(client.auth, onSignedOut),
    },
    watchNetwork,
    // The language is read again when the app returns (settings may have changed meanwhile).
    watchForeground: (onForeground) =>
      watchForeground(() => {
        refreshLocale();
        onForeground();
      }),
    timers: TIMERS,
  });
  const running = engine;
  registerSyncActions(running);
  // Buffered telemetry reaches the outbox before the app may be killed in the background.
  const stopFlush = watchBackground(uiEvents.flush);
  return {
    ok: true,
    userId: session.userId,
    stop: () => {
      uiEvents.flush();
      stopFlush();
      running.stop();
      registerSyncActions(null);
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
