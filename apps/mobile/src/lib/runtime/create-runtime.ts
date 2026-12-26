import type { Clock } from '@tally/shared/commands';
import type { Locale } from '@tally/shared/model';
import type { ZoneOffset } from '@tally/shared/workout';

import { readCatalog, type ShippedCatalog, storeShippedCatalog } from '../db/catalog-store';
import type { LocalDb } from '../db/local-db';
import { createSqliteReadModel } from '../db/sqlite-read-model';
import type { ReportError } from '../errors/error-sink';
import type { AppStore } from '../store/app-store';
import { createDispatcher } from '../store/dispatch';
import type { Dispatch } from '../store/dispatch-types';
import { createGestureRunner, type GestureRunner } from '../store/gesture';
import type { HistoryReader } from '../store/history-reader';
import { showCatalog, type ShownCatalogStore } from '../store/shown-catalog-store';
import { projectInto } from '../store/store-writes';
import type { ToastStore } from '../store/toast-store';
import { ensureFirstSettings } from './first-settings';

// The runtime of a phone, assembled from what it is given (the app's own database, clock and ids in
// start-runtime.ts; test ones elsewhere), so the same assembly runs on the device and in the tests. Its
// start asks nothing of the network. It writes the first settings row when the phone has none, and the
// shipped catalog when the phone's is older or missing; it reads the catalog for the screens, projects the
// store, and makes the dispatcher, the gesture runner and what reads the history.

export type RuntimeDeps = {
  readonly db: LocalDb;
  readonly store: AppStore;
  readonly toasts: ToastStore;
  /** The catalog the screens read. */
  readonly shownCatalog: ShownCatalogStore;
  readonly locale: Locale;
  /** The exercise catalog the app ships with. */
  readonly shippedCatalog: ShippedCatalog;
  readonly clock: Clock;
  readonly zone: ZoneOffset;
  readonly newId: () => string;
  readonly report: ReportError;
};

type Runtime = {
  readonly dispatch: Dispatch;
  readonly gesture: GestureRunner;
  readonly history: HistoryReader;
};

export const createRuntime = (deps: RuntimeDeps): Runtime => {
  const { db, store, toasts, clock, zone, newId, report } = deps;
  ensureFirstSettings(db, deps.locale);
  storeShippedCatalog(db, deps.shippedCatalog);
  showCatalog(deps.shownCatalog, readCatalog(db));
  const model = createSqliteReadModel(db);
  projectInto(store, model);
  return {
    dispatch: createDispatcher({ db, store, toasts, clock, zone, newId, report }),
    gesture: createGestureRunner({ db, store, toasts, report }),
    history: model,
  };
};
