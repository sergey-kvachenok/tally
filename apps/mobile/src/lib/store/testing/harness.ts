import { COMMAND_KIND, COMMAND_SOURCE } from '@tally/shared/commands';
import { TEST_ID, TEST_NOW, testUuid } from '@tally/shared/testing';

import type { LocalDb } from '../../db/local-db';
import { openMigratedNodeDb } from '../../db/testing/node-local-db';
import { type AppStore, createAppStore } from '../app-store';
import { createDispatcher } from '../dispatch';
import type { Dispatch, DispatchInput } from '../dispatch-types';
import { createGestureRunner, type GestureRunner } from '../gesture';
import { createToastStore, type ToastStore } from '../toast-store';

// A dispatcher over an in-memory database for tests: sequential ids from 1000, a clock that
// advances one second per reading, a counter of outbox triggers.

export type Harness = {
  readonly db: LocalDb;
  readonly store: AppStore;
  readonly toasts: ToastStore;
  readonly dispatch: Dispatch;
  /** One gesture: one transaction, one store notification. */
  readonly gesture: GestureRunner;
  readonly triggers: () => number;
  /** Every report of the dispatcher's error sink. */
  readonly reported: string[];
};

const FIRST_ID = 1000;
const MS_PER_TICK = 1000;

export const createHarness = (
  db: LocalDb = openMigratedNodeDb(),
  store: AppStore = createAppStore(),
): Harness => {
  const toasts = createToastStore();
  let ids = FIRST_ID;
  let ticks = 0;
  let triggered = 0;
  const reported: string[] = [];
  const dispatch = createDispatcher({
    db,
    store,
    toasts,
    userId: TEST_ID.User,
    deviceId: TEST_ID.Device,
    clock: () => new Date(Date.parse(TEST_NOW) + (ticks += 1) * MS_PER_TICK),
    newId: () => testUuid((ids += 1)),
    onEnqueued: () => {
      triggered += 1;
    },
    reportError: (kind) => reported.push(kind),
  });
  const gesture = createGestureRunner({ db, store, toasts, userId: TEST_ID.User });
  return { db, store, toasts, dispatch, gesture, triggers: () => triggered, reported };
};

/** StartWorkout input with a dispatch-made workout id; `replaces` for "Start new". */
export const startWorkoutInput = (
  replaces?: string,
): DispatchInput<typeof COMMAND_KIND.StartWorkout> => ({
  kind: COMMAND_KIND.StartWorkout,
  source: COMMAND_SOURCE.Ui,
  payload: ({ newId, now }) => ({
    workoutId: newId(),
    templateId: null,
    templateVersionId: null,
    programRoundItemId: null,
    startedAt: now,
    defaultRestSec: 90,
    displayUnit: 'kg',
    ...(replaces === undefined ? {} : { replaces }),
  }),
});
