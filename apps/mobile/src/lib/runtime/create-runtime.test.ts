import { COMMAND_KIND, COMMAND_SOURCE, REFUSAL_REASON } from '@tally/shared/commands';
import { DEFAULT_SETTINGS, LOCALE, TABLE_NAME } from '@tally/shared/model';
import { fixedClock, TEST_ID, TEST_NOW, testUuid } from '@tally/shared/testing';
import { describe, expect, it } from 'vitest';

import type { LocalDb } from '../db/local-db';
import { markOutboxRefused, readOutboxBatch } from '../db/outbox';
import { createSqliteReadModel } from '../db/sqlite-read-model';
import { readSyncMeta, SYNC_META_KEY, SYNC_META_TABLE } from '../db/sync-meta';
import { failingDb, INJECTED_FAILURE } from '../db/testing/failing-db';
import { openMigratedNodeDb } from '../db/testing/node-local-db';
import { snapshotLocalDb } from '../db/testing/snapshot';
import { createAppStore } from '../store/app-store';
import { createToastStore } from '../store/toast-store';
import { SYNC_ERROR_KIND } from '../sync/report-sync-error';
import { memoryStorage, testServerClient } from '../sync/testing/controlled-server';
import { manualTimers } from '../sync/testing/manual-timers';
import { createRuntime } from './create-runtime';

// The bound runtime's start (create-runtime.ts): the first settings row and its seed, the store,
// and the report of a refusal still waiting.

const start = (db: LocalDb, reported: string[] = []) => {
  let ids = 500;
  const store = createAppStore();
  const runtime = createRuntime({
    db,
    store,
    toasts: createToastStore(),
    client: testServerClient(
      memoryStorage(),
      () => Promise.reject(new TypeError('no network in this test')),
      manualTimers(),
    ),
    userId: TEST_ID.User,
    deviceId: TEST_ID.Device,
    locale: LOCALE.Pl,
    clock: fixedClock(),
    newId: () => testUuid((ids += 1)),
    timers: manualTimers(),
    report: (kind) => reported.push(kind),
  });
  return { runtime, store };
};

const seedOf = (db: LocalDb): unknown =>
  JSON.parse(readSyncMeta(db, SYNC_META_KEY.FirstSettingsRow) ?? 'null');

describe('createRuntime', () => {
  it('writes the first settings row and keeps it as the registration seed', () => {
    const db = openMigratedNodeDb();
    const { store } = start(db);
    const expected = {
      userId: TEST_ID.User,
      locale: LOCALE.Pl,
      ...DEFAULT_SETTINGS,
      clientTs: TEST_NOW,
      updatedAt: TEST_NOW,
    };
    expect(createSqliteReadModel(db, TEST_ID.User).getSettings(TEST_ID.User)).toMatchObject(
      expected,
    );
    expect(seedOf(db)).toEqual(expected);
    expect(store.getState().settings).toMatchObject({ locale: LOCALE.Pl });
  });

  it('writes neither the row nor the seed when one of them fails; the next start writes both', () => {
    const db = failingDb(openMigratedNodeDb());
    const before = snapshotLocalDb(db);
    // The row is written by then: the seed is the one write to sync_meta of a first start.
    db.failOnce(`INSERT INTO ${SYNC_META_TABLE}`);
    expect(() => start(db)).toThrow(INJECTED_FAILURE);
    expect(snapshotLocalDb(db)).toEqual(before);
    start(db);
    expect(seedOf(db)).toMatchObject({ userId: TEST_ID.User, locale: LOCALE.Pl });
    expect(createSqliteReadModel(db, TEST_ID.User).getSettings(TEST_ID.User)).toMatchObject({
      locale: LOCALE.Pl,
    });
  });

  it('keeps the row and the seed as they are on the next start', () => {
    const db = openMigratedNodeDb();
    const { runtime } = start(db);
    const seed = seedOf(db);
    runtime.dispatch({
      kind: COMMAND_KIND.UpdateSettings,
      source: COMMAND_SOURCE.Ui,
      payload: { theme: 'night' },
    });
    start(db);
    expect(seedOf(db)).toEqual(seed);
    expect(db.all(`SELECT theme FROM ${TABLE_NAME.UserSettings}`)).toEqual([{ theme: 'night' }]);
  });

  it('reports once, at start, a refused command still waiting from an earlier run', () => {
    const db = openMigratedNodeDb();
    const { runtime } = start(db);
    const dispatched = runtime.dispatch({
      kind: COMMAND_KIND.UpdateSettings,
      source: COMMAND_SOURCE.Ui,
      payload: { theme: 'night' },
    });
    const [queued] = readOutboxBatch(db, 1);
    markOutboxRefused(db, String(queued?.commandId), REFUSAL_REASON.InvalidPayload);
    const reported: string[] = [];
    start(db, reported);
    expect(dispatched.ok).toBe(true);
    expect(reported).toEqual([SYNC_ERROR_KIND.Refused]);
  });
});
