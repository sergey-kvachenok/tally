import { COMMAND_KIND, type PayloadOf } from '@tally/shared/commands';
import { TABLE_NAME } from '@tally/shared/model';
import { makeSettings, TEST_ID, TEST_NOW, testUuid } from '@tally/shared/testing';

import type { LocalDb } from '../../db/local-db';
import { openMigratedNodeDb } from '../../db/testing/node-local-db';
import { createSqliteReadModel } from '../../db/sqlite-read-model';
import { seedChanges } from '../../db/testing/seed';
import { writeRowChanges } from '../../db/write-row-changes';
import { type AppStore, createAppStore } from '../app-store';
import { createDispatcher } from '../dispatch';
import type { Dispatch, DispatchInput } from '../dispatch-types';
import { createGestureRunner, type GestureRunner } from '../gesture';
import { projectInto } from '../store-writes';
import { createToastStore, type ToastStore } from '../toast-store';

// A dispatcher over an in-memory database for tests: sequential ids from 1000, a clock that
// advances one second per reading, the dispatcher's reports. The default database holds
// the user's settings row (the command the mechanism is proven on changes it), and the store shows it.

export type Harness = {
  readonly db: LocalDb;
  readonly store: AppStore;
  readonly toasts: ToastStore;
  readonly dispatch: Dispatch;
  /** One gesture: one transaction, one store notification. */
  readonly gesture: GestureRunner;
  /** Every report of the dispatcher's error sink. */
  readonly reported: string[];
  /** How many commands were applied. */
  readonly applied: () => number;
};

const FIRST_ID = 1000;
const MS_PER_TICK = 1000;

/** A migrated in-memory database with the default settings row. */
export const openSettingsDb = (): LocalDb => {
  const db = openMigratedNodeDb();
  writeRowChanges(db, seedChanges({ [TABLE_NAME.UserSettings]: [makeSettings()] }), TEST_NOW);
  return db;
};

export const createHarness = (
  db: LocalDb = openSettingsDb(),
  store: AppStore = createAppStore(),
  toasts: ToastStore = createToastStore(),
): Harness => {
  let ids = FIRST_ID;
  let ticks = 0;
  const reported: string[] = [];
  let applied = 0;
  const plain = createDispatcher({
    db,
    store,
    toasts,
    userId: TEST_ID.User,
    clock: () => new Date(Date.parse(TEST_NOW) + (ticks += 1) * MS_PER_TICK),
    newId: () => testUuid((ids += 1)),
    report: (kind) => reported.push(kind),
  });
  const dispatch: Dispatch = (input, options) => {
    const result = plain(input, options);
    if (result.ok) applied += 1;
    return result;
  };
  projectInto(store, createSqliteReadModel(db, TEST_ID.User));
  const gesture = createGestureRunner({ db, store, toasts });
  return { db, store, toasts, dispatch, gesture, reported, applied: () => applied };
};

/** UpdateSettings input of `patch`. */
export const settingsInput = (
  patch: PayloadOf<typeof COMMAND_KIND.UpdateSettings>,
): DispatchInput<typeof COMMAND_KIND.UpdateSettings> => ({
  kind: COMMAND_KIND.UpdateSettings,
  payload: patch,
});
