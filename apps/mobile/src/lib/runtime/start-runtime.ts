import { DatabaseRefused } from '../db/database-refused';
import type { LocalDb } from '../db/local-db';
import { checkOpenLocalDb, openLocalDb } from '../db/open-local-db';
import { reportUnlessRefused } from '../db/report-unless-refused';
import { SHIPPED_CATALOG } from '../db/shipped-catalog';
import { ERROR_KIND } from '../errors/constants';
import { reportError } from '../errors/error-sink';
import { detectLocale, refreshLocale } from '../i18n/use-messages';
import { appStore } from '../store/app-store';
import { registerDispatcher } from '../store/dispatcher-registry';
import { registerHistory } from '../store/history-reader';
import { newUuid } from '../store/new-uuid';
import { shownCatalogStore } from '../store/shown-catalog-store';
import { toastStore } from '../store/toast-store';
import { createRuntime } from './create-runtime';
import { systemClock, systemZone } from './system-clock';
import { watchActivity } from './watch-activity';

// App bootstrap: the runtime (create-runtime.ts) over the device's own database, clock and ids. Runs
// once per process and waits for nothing. A start that failed, and a runtime whose database was found
// broken while it ran, are started anew by "Try again", with a connection of their own.

export type RuntimeFailure = { readonly ok: false; readonly error: unknown };
export type RuntimeResult = { readonly ok: true; readonly stop: () => void } | RuntimeFailure;

type Running = { readonly db: LocalDb; readonly stop: () => void };

/** The runtime that runs, or the one that was lost, until the next start closes its database. */
let running: Running | null = null;
let started: Promise<RuntimeResult> | null = null;
let failed = false;

type LostListener = (failure: RuntimeFailure) => void;
let onLost: LostListener | null = null;

/** Tells of a runtime that ran and cannot go on; one listener, null: none. */
export const watchRuntimeLost = (listener: LostListener | null): void => {
  onLost = listener;
};

/** One report for each time the runtime fails, whoever listens. Of an error only the operation is sent. */
const failedWith = (error: unknown): RuntimeFailure => {
  const operation = error instanceof DatabaseRefused ? error.message : 'did not start';
  reportError(ERROR_KIND.Runtime, operation, error);
  return { ok: false, error };
};

/** The database was found broken: no command is taken from here on. A start that meets it fails by itself. */
const lose = (error: DatabaseRefused): void => {
  if (running === null) return;
  const failure = failedWith(error);
  running.stop();
  started = Promise.resolve(failure);
  failed = true;
  onLost?.(failure);
};

const close = (db: LocalDb): void => {
  try {
    db.close();
  } catch (error) {
    reportError(ERROR_KIND.Runtime, 'a connection did not close', error);
  }
};

const runOver = (db: LocalDb): Running => {
  const { dispatch, gesture, history } = createRuntime({
    db,
    store: appStore,
    toasts: toastStore,
    shownCatalog: shownCatalogStore,
    locale: detectLocale(),
    shippedCatalog: SHIPPED_CATALOG,
    clock: systemClock,
    zone: systemZone,
    newId: newUuid,
    report: reportUnlessRefused,
  });
  const stopWatching = watchActivity({
    // The phone's language is read again when the app returns: it may have changed meanwhile.
    onForeground: () => {
      refreshLocale();
    },
    onBackground: () => undefined,
  });
  // The last of it: a start that failed takes no command.
  registerHistory(history);
  registerDispatcher(dispatch, gesture);
  return {
    db,
    stop: () => {
      stopWatching();
      registerDispatcher(null);
      registerHistory(null);
    },
  };
};

const start = (): RuntimeResult => {
  if (running !== null) {
    // SQLite folds its journal into the database when the last connection closes: not into a broken one.
    checkOpenLocalDb();
    close(running.db);
    running = null;
  }
  const db = openLocalDb(lose);
  try {
    running = runOver(db);
  } catch (error) {
    close(db);
    throw error;
  }
  return { ok: true, stop: running.stop };
};

/** Starts the runtime once; later calls share the first start. Never rejects. */
export const startRuntimeOnce = (): Promise<RuntimeResult> => {
  started ??= Promise.resolve()
    .then(start)
    .catch(failedWith)
    .then((result) => {
      failed = !result.ok;
      return result;
    });
  return started;
};

/** "Try again" after a failure: starts anew; a running or pending start is shared. */
export const retryRuntimeStart = (): Promise<RuntimeResult> => {
  if (failed) {
    started = null;
    failed = false;
  }
  return startRuntimeOnce();
};
