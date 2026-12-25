import { readFileSync } from 'node:fs';

import catalogSource from '@tally/shared/catalog.json';
import type { Clock } from '@tally/shared/commands';
import { LOCALE } from '@tally/shared/model';
import { TEST_ID, testUuid } from '@tally/shared/testing';

import type { LocalDb } from '../../apps/mobile/src/lib/db/local-db';
import type { ShippedCatalog } from '../../apps/mobile/src/lib/db/catalog-store';
import { readOutboxEntries } from '../../apps/mobile/src/lib/db/outbox';
import { createSqliteReadModel } from '../../apps/mobile/src/lib/db/sqlite-read-model';
import { SYNC_META_KEY, writeSyncMeta } from '../../apps/mobile/src/lib/db/sync-meta';
import { openMigratedNodeDb } from '../../apps/mobile/src/lib/db/testing/node-local-db';
import { createRuntime, type Runtime } from '../../apps/mobile/src/lib/runtime/create-runtime';
import { type AppStore, createAppStore } from '../../apps/mobile/src/lib/store/app-store';
import type { DispatchResult } from '../../apps/mobile/src/lib/store/dispatch-types';
import { settingsInput } from '../../apps/mobile/src/lib/store/testing/harness';
import { createShownCatalogStore } from '../../apps/mobile/src/lib/store/shown-catalog-store';
import { createToastStore, type ToastStore } from '../../apps/mobile/src/lib/store/toast-store';
import { CLIENT_RPC } from '../../apps/mobile/src/lib/sync/client-rpc.generated';
import {
  type MemoryStorage,
  memoryStorage,
  persistedSession,
  testServerClient,
} from '../../apps/mobile/src/lib/sync/testing/controlled-server';
import {
  type ManualTimers,
  manualTimers,
} from '../../apps/mobile/src/lib/sync/testing/manual-timers';
import type { SchemaDb } from './harness';
import { serverStandIn, type ServerStandIn } from './server-stand-in';
import { settingsDifferences, settingsRow } from './write-path';

// A phone made of the app's own code: the production runtime (create-runtime.ts: dispatch, the
// SQLite outbox, the binding, the registration, the sync, the real supabase-js client) over
// node:sqlite, talking to the replayed migrations through the stand-ins of the Data API and of the
// auth server. Only I/O is replaced: the network (server-stand-in.ts) and the session storage.

/** Ids count down from here: an order by id would reverse the dispatch order. */
const LAST_ID = 9_000;

/** What of a phone outlives a killed app: its database, its stored session, its network. */
export type PhoneParts = {
  readonly local: LocalDb;
  readonly storage: MemoryStorage;
  readonly server: ServerStandIn;
  readonly clock: Clock;
  readonly newId: () => string;
};

export type Phone = PhoneParts & {
  readonly runtime: Runtime;
  readonly store: AppStore;
  readonly toasts: ToastStore;
  readonly timers: ManualTimers;
  /** The kinds of the failures the phone reported in this run. */
  readonly reported: readonly string[];
  /** The phone's settings row (camelCase), as it shows it. */
  readonly settings: () => Readonly<Record<string, unknown>>;
};

/** A phone after a clean install: no account, no session, nothing stored. */
export const cleanInstall = (
  db: SchemaDb,
  clock: Clock,
  local: LocalDb = openMigratedNodeDb(),
): PhoneParts => {
  let id = LAST_ID;
  const newId = () => testUuid((id -= 1));
  return { local, storage: memoryStorage(), server: serverStandIn(db), clock, newId };
};

/**
 * Starts the app on a phone; again on the same parts, it is the start after a kill, with another
 * `shippedCatalog` the start of an updated app.
 */
export const startApp = (
  parts: PhoneParts,
  shippedCatalog: ShippedCatalog = catalogSource,
): Phone => {
  const { local, storage, server, clock, newId } = parts;
  const store = createAppStore();
  const toasts = createToastStore();
  const timers = manualTimers();
  const reported: string[] = [];
  const runtime = createRuntime({
    db: local,
    store,
    toasts,
    shownCatalog: createShownCatalogStore(),
    client: testServerClient(storage, server.fetch, timers),
    deviceId: TEST_ID.Device,
    locale: LOCALE.Ru,
    shippedCatalog,
    clock,
    newId,
    timers,
    report: (kind) => reported.push(kind),
    nameUser: () => undefined,
    isActive: () => true,
  });
  const settings = () => {
    const row = store.getState().settings;
    if (row === null) throw new Error('the phone has no settings row');
    return { ...createSqliteReadModel(local, row.userId).getSettings(row.userId) };
  };
  return { ...parts, runtime, store, toasts, timers, reported, settings };
};

/** A phone already bound to the account of TEST_ID.User, not registered yet. */
export const createPhone = (db: SchemaDb, clock: Clock): Phone => {
  const parts = cleanInstall(db, clock);
  writeSyncMeta(parts.local, SYNC_META_KEY.UserId, TEST_ID.User);
  parts.storage.setSession(persistedSession(TEST_ID.User));
  return startApp(parts);
};

/** What a dispatch that applied gives; any other result fails the test with its reason. */
export const applied = (result: DispatchResult): Extract<DispatchResult, { ok: true }> => {
  if (!result.ok) throw new Error(`not applied: ${JSON.stringify(result)}`);
  return result;
};

/** Dispatches a settings edit as a screen does; the id of its command. */
export const edit = (phone: Phone, patch: Parameters<typeof settingsInput>[0]): string =>
  applied(phone.runtime.dispatch(settingsInput(patch))).command.commandId;

/** The scripts docs/setup.md runs on dev. */
export const devScript = (name: string): string =>
  readFileSync(new URL(`../dev/${name}.sql`, import.meta.url), 'utf8');
export const REFUSE_SQL = devScript('refuse-waiting-command');

/** Makes the server answer the waiting command `id` with a refusal, by data alone, as on dev. */
export const refuseOnServer = async (db: SchemaDb, phone: Phone, id: string): Promise<void> => {
  const entry = readOutboxEntries(phone.local).find(({ commandId }) => commandId === id);
  await db.admin(REFUSE_SQL, [TEST_ID.User, String(entry?.envelope)]);
};

/** Loses the answer of the first batch, once the server committed it. */
export const loseFirstBatchAnswer = (server: ServerStandIn): void => {
  let lost = false;
  server.afterEach((call) => {
    if (call.rpc === CLIENT_RPC.ApplyCommands.name && !lost) {
      lost = true;
      server.loseNextAnswer();
    }
    return Promise.resolve();
  });
};

/** The fields in which the server's settings row differs from the phone's (none: converged). */
export const differences = async (db: SchemaDb, phone: Phone): Promise<readonly string[]> => {
  const mine = phone.settings();
  return settingsDifferences((await settingsRow(db, String(mine.userId))) ?? {}, mine);
};
