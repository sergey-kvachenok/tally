import { COMMAND_KIND, COMMAND_SOURCE, type PayloadOf } from '@tally/shared/commands';
import { TABLE_NAME } from '@tally/shared/model';
import { makeSettings, TEST_ID, TEST_NOW, testUuid } from '@tally/shared/testing';

import type { LocalDb } from '../../db/local-db';
import { openMigratedNodeDb } from '../../db/testing/node-local-db';
import { seedChanges } from '../../db/testing/seed';
import { writeRowChanges } from '../../db/write-row-changes';
import { type AppStore, createAppStore } from '../app-store';
import { createDispatcher } from '../dispatch';
import type { Dispatch, DispatchInput } from '../dispatch-types';
import { createGestureRunner, type GestureRunner } from '../gesture';
import { createToastStore, type ToastStore } from '../toast-store';

// A dispatcher over an in-memory database for tests: sequential ids from 1000, a clock that
// advances one second per reading, the dispatcher's reports. The default database holds
// the user's settings row (the command the mechanism is proven on changes it).

export type Harness = {
  readonly db: LocalDb;
  readonly store: AppStore;
  readonly toasts: ToastStore;
  readonly dispatch: Dispatch;
  /** One gesture: one transaction, one store notification. */
  readonly gesture: GestureRunner;
  /** Every report of the dispatcher's error sink. */
  readonly reported: string[];
  /** What dispatch calls after each queued command; a test replaces it. */
  readonly hook: { onEnqueued: () => void };
};

const FIRST_ID = 1000;
const MS_PER_TICK = 1000;

/** A migrated in-memory database with the default settings row. */
export const openSettingsDb = (): LocalDb => {
  const db = openMigratedNodeDb();
  writeRowChanges(db, seedChanges({ [TABLE_NAME.UserSettings]: [makeSettings()] }));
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
  const hook = { onEnqueued: (): void => undefined };
  const dispatch = createDispatcher({
    db,
    store,
    toasts,
    userId: TEST_ID.User,
    deviceId: TEST_ID.Device,
    clock: () => new Date(Date.parse(TEST_NOW) + (ticks += 1) * MS_PER_TICK),
    newId: () => testUuid((ids += 1)),
    onEnqueued: () => {
      hook.onEnqueued();
    },
    reportError: (kind) => reported.push(kind),
  });
  const gesture = createGestureRunner({ db, store, toasts, userId: TEST_ID.User });
  return { db, store, toasts, dispatch, gesture, reported, hook };
};

/** UpdateSettings input of `patch`. */
export const settingsInput = (
  patch: PayloadOf<typeof COMMAND_KIND.UpdateSettings>,
): DispatchInput<typeof COMMAND_KIND.UpdateSettings> => ({
  kind: COMMAND_KIND.UpdateSettings,
  source: COMMAND_SOURCE.Ui,
  payload: patch,
});
