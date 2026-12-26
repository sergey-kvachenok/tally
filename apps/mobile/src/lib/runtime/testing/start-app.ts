import {
  type Clock,
  COMMAND_SOURCE,
  type ImplementedKind,
  type InverseCommand,
} from '@tally/shared/commands';
import { LOCALE, TABLE_NAMES } from '@tally/shared/model';
import {
  DEADLIFT,
  makeCatalog,
  PLANK,
  projectDomainState,
  SQUAT,
  TEST_ID,
  testIsoAt,
  testUuid,
} from '@tally/shared/testing';

import type { ShippedCatalog } from '../../db/catalog-store';
import type { LocalDb } from '../../db/local-db';
import { createSqliteReadModel } from '../../db/sqlite-read-model';
import { openMigratedNodeDb } from '../../db/testing/node-local-db';
import { createAppStore } from '../../store/app-store';
import type { DispatchInput, DispatchResult } from '../../store/dispatch-types';
import { createShownCatalogStore } from '../../store/shown-catalog-store';
import { createToastStore } from '../../store/toast-store';
import {
  controlledFetch,
  memoryStorage,
  testServerClient,
} from '../../sync/testing/controlled-server';
import { manualTimers } from '../../sync/testing/manual-timers';
import { createRuntime } from '../create-runtime';

// Tests only: the production runtime over node:sqlite, without an account and without a network, and
// its start again on the same database after the app was killed.

/** What a kill leaves: the database, and a clock and ids that never give the same again. */
type Phone = { readonly db: LocalDb; readonly clock: Clock; readonly newId: () => string };

/** What a builder of the app makes; the source is always the screen. */
type Input = {
  [K in ImplementedKind]: Pick<DispatchInput<K>, 'kind' | 'payload'>;
}[ImplementedKind];
type Applied = Extract<DispatchResult, { ok: true }>;

const launch = (phone: Phone, shippedCatalog: ShippedCatalog) => {
  const { db } = phone;
  const store = createAppStore();
  const toasts = createToastStore();
  const shownCatalog = createShownCatalogStore();
  const timers = manualTimers();
  const server = controlledFetch(() => Promise.reject(new TypeError('no network')));
  const runtime = createRuntime({
    ...phone,
    store,
    toasts,
    shownCatalog,
    client: testServerClient(memoryStorage(), server.fetch, timers),
    deviceId: TEST_ID.Device,
    locale: LOCALE.Ru,
    shippedCatalog,
    timers,
    report: (kind) => {
      throw new Error(`reported: ${kind}`);
    },
    nameUser: () => undefined,
    isActive: () => true,
  });
  return {
    db,
    server,
    toasts,
    newId: phone.newId,
    state: store.getState,
    catalog: () => shownCatalog.getState().catalog ?? [],
    /** Dispatches a gesture that must apply. */
    run: (input: Input | InverseCommand): Applied => {
      const result = runtime.dispatch<ImplementedKind>({ ...input, source: COMMAND_SOURCE.Ui });
      if (!result.ok) throw new Error(`not applied: ${JSON.stringify(result)}`);
      return result;
    },
    /** Every row of the user, as they know it: an «Отменить» writes it with a later clock. */
    rows: () => {
      const model = createSqliteReadModel(db, String(store.getState().settings?.userId));
      return projectDomainState(
        Object.fromEntries(TABLE_NAMES.map((table) => [table, model.rows(table)])),
      );
    },
  };
};

export type StartedApp = ReturnType<typeof launch> & {
  /** The app killed and started again, or a later version of it with a catalog of its own. */
  readonly restart: (shippedCatalog?: ShippedCatalog) => StartedApp;
};

const started = (phone: Phone, shippedCatalog: ShippedCatalog): StartedApp => ({
  ...launch(phone, shippedCatalog),
  restart: (later = shippedCatalog) => started(phone, later),
});

/** The first start of the app on an empty phone. */
export const startApp = (
  shippedCatalog: ShippedCatalog = makeCatalog(1, SQUAT, DEADLIFT, PLANK),
): StartedApp => {
  let ids = 500;
  let seconds = -1;
  const clock = () => new Date(testIsoAt((seconds += 1)));
  const newId = () => testUuid((ids += 1));
  return started({ db: openMigratedNodeDb(), clock, newId }, shippedCatalog);
};
