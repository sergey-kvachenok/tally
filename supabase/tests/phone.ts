import type { Clock } from '@tally/shared/commands';
import { LOCALE, snakeOf, type UserSettings, userSettingsSchema } from '@tally/shared/model';
import { TEST_ID, testUuid } from '@tally/shared/testing';

import type { LocalDb } from '../../apps/mobile/src/lib/db/local-db';
import { createSqliteReadModel } from '../../apps/mobile/src/lib/db/sqlite-read-model';
import { openMigratedNodeDb } from '../../apps/mobile/src/lib/db/testing/node-local-db';
import { createRuntime, type Runtime } from '../../apps/mobile/src/lib/runtime/create-runtime';
import { createAppStore } from '../../apps/mobile/src/lib/store/app-store';
import { createToastStore } from '../../apps/mobile/src/lib/store/toast-store';
import {
  memoryStorage,
  persistedSession,
  testServerClient,
} from '../../apps/mobile/src/lib/sync/testing/controlled-server';
import { manualTimers } from '../../apps/mobile/src/lib/sync/testing/manual-timers';
import type { SchemaDb } from './harness';
import { postgrestStandIn, type PostgrestStandIn } from './postgrest-stand-in';
import { settingsRow } from './write-path';

// A phone made of the app's own code, bound to a server account: the production runtime
// (create-runtime.ts: dispatch, the SQLite outbox, the registration, the sync pass, the real
// supabase-js client) over node:sqlite, talking to the replayed migrations through the Data API
// stand-in. Only I/O is replaced: the network (postgrest-stand-in.ts) and the session storage.

/** Command ids count down from here: an order by id would reverse the dispatch order. */
const LAST_ID = 9_000;

export type Phone = {
  readonly local: LocalDb;
  readonly runtime: Runtime;
  readonly server: PostgrestStandIn;
  /** The phone's settings row (camelCase), as it shows it. */
  readonly settings: () => Readonly<Record<string, unknown>>;
};

export const createPhone = (db: SchemaDb, clock: Clock): Phone => {
  const local = openMigratedNodeDb();
  const storage = memoryStorage();
  storage.setSession(persistedSession(TEST_ID.User));
  const server = postgrestStandIn(db);
  let id = LAST_ID;
  const runtime = createRuntime({
    db: local,
    store: createAppStore(),
    toasts: createToastStore(),
    client: testServerClient(storage, server.fetch, manualTimers()),
    userId: TEST_ID.User,
    deviceId: TEST_ID.Device,
    locale: LOCALE.Ru,
    clock,
    newId: () => testUuid((id -= 1)),
    timers: manualTimers(),
    report: () => undefined,
    isActive: () => true,
  });
  const settings = () => {
    const row = createSqliteReadModel(local, TEST_ID.User).getSettings(TEST_ID.User);
    if (row === null) throw new Error('the phone has no settings row');
    return row;
  };
  return { local, runtime, server, settings };
};

/** The fields a settings row has on both sides, and the client clock last-write-wins keeps. */
const COMPARED = [...(Object.keys(userSettingsSchema.shape) as (keyof UserSettings)[]), 'clientTs'];

const serverValue = (value: unknown): unknown =>
  value instanceof Date ? value.toISOString() : value;

/** The fields in which the server's settings row differs from the phone's (none: converged). */
export const differences = async (db: SchemaDb, phone: Phone): Promise<readonly string[]> => {
  const server = (await settingsRow(db, TEST_ID.User)) ?? {};
  const mine = phone.settings();
  return COMPARED.filter((field) => serverValue(server[snakeOf(field)]) !== mine[field]);
};
