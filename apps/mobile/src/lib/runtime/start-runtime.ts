import { openLocalDb } from '../db/open-local-db';
import { SHIPPED_CATALOG } from '../db/shipped-catalog';
import { reportError } from '../errors/error-sink';
import { detectLocale, refreshLocale } from '../i18n/use-messages';
import { appStore } from '../store/app-store';
import { registerDispatcher } from '../store/dispatcher-registry';
import { newUuid } from '../store/new-uuid';
import { shownCatalogStore } from '../store/shown-catalog-store';
import { toastStore } from '../store/toast-store';
import { createRuntime } from './create-runtime';
import { systemClock } from './system-clock';
import { watchActivity } from './watch-activity';

// App bootstrap: the runtime (create-runtime.ts) over the device's own database, clock and ids. Runs
// once per process and waits for nothing.

export type RuntimeResult =
  | { readonly ok: true; readonly stop: () => void }
  | { readonly ok: false; readonly error: unknown };

const start = (): RuntimeResult => {
  const { dispatch, gesture } = createRuntime({
    db: openLocalDb(),
    store: appStore,
    toasts: toastStore,
    shownCatalog: shownCatalogStore,
    locale: detectLocale(),
    shippedCatalog: SHIPPED_CATALOG,
    clock: systemClock,
    newId: newUuid,
    report: reportError,
  });
  registerDispatcher(dispatch, gesture);
  const stopWatching = watchActivity({
    // The phone's language is read again when the app returns: it may have changed meanwhile.
    onForeground: () => {
      refreshLocale();
    },
    onBackground: () => undefined,
  });
  return {
    ok: true,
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
  started ??= Promise.resolve()
    .then(start)
    .catch((error: unknown) => ({ ok: false as const, error }))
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
