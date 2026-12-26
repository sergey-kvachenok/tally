import { type Clock, type Command } from '@tally/shared/commands';
import { LOCALE, TABLE_NAMES } from '@tally/shared/model';
import {
  DEADLIFT,
  makeCatalog,
  PLANK,
  projectDomainState,
  SQUAT,
  TEST_ZONE,
  testIsoAt,
  testUuid,
} from '@tally/shared/testing';
import type { ZoneOffset } from '@tally/shared/workout';

import type { ShippedCatalog } from '../../db/catalog-store';
import type { LocalDb } from '../../db/local-db';
import { createSqliteReadModel } from '../../db/sqlite-read-model';
import { openMigratedNodeDb } from '../../db/testing/node-local-db';
import { createAppStore } from '../../store/app-store';
import type { AnyDispatchInput, DispatchResult } from '../../store/dispatch-types';
import { registerHistory } from '../../store/history-reader';
import { createShownCatalogStore } from '../../store/shown-catalog-store';
import { createToastStore } from '../../store/toast-store';
import { createRuntime } from '../create-runtime';

// Tests only: the production runtime over node:sqlite, and its start again on the same database after the app was killed.

/** What a kill leaves: the database, the time and the zone of the phone, and ids that never give the same again. */
type Phone = {
  readonly db: LocalDb;
  readonly clock: Clock;
  readonly zone: ZoneOffset;
  readonly newId: () => string;
};

type Applied = Extract<DispatchResult, { ok: true }>;

const launch = (phone: Phone, shippedCatalog: ShippedCatalog) => {
  const { db } = phone;
  const store = createAppStore();
  const toasts = createToastStore();
  const shownCatalog = createShownCatalogStore();
  const runtime = createRuntime({
    ...phone,
    store,
    toasts,
    shownCatalog,
    locale: LOCALE.Ru,
    shippedCatalog,
    report: (kind) => {
      throw new Error(`reported: ${kind}`);
    },
  });
  registerHistory(createSqliteReadModel(db));
  return {
    db,
    toasts,
    newId: phone.newId,
    state: store.getState,
    catalog: () => shownCatalog.getState().catalog ?? [],
    /** Dispatches a gesture that must apply. */
    run: (input: AnyDispatchInput): Applied => {
      const result = runtime.dispatch(input as Command);
      if (!result.ok) throw new Error(`not applied: ${JSON.stringify(result)}`);
      return result;
    },
    /** Every row of the user. */
    rows: () => {
      const model = createSqliteReadModel(db);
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

/** The first start of the app on an empty phone, whose clock and zone are its own or the `time` of a test. */
export const startApp = (
  shippedCatalog: ShippedCatalog = makeCatalog(1, SQUAT, DEADLIFT, PLANK),
  time: Partial<Pick<Phone, 'clock' | 'zone'>> = {},
): StartedApp => {
  let ids = 500;
  let seconds = -1;
  const clock = () => new Date(testIsoAt((seconds += 1)));
  const newId = () => testUuid((ids += 1));
  return started(
    { db: openMigratedNodeDb(), clock, zone: TEST_ZONE, newId, ...time },
    shippedCatalog,
  );
};
