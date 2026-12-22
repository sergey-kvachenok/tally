import type { ApplyCommandsAnswer } from '@tally/shared/commands';
import { LOCALE, THEME_NAME } from '@tally/shared/model';
import { TEST_ID, testIsoAt } from '@tally/shared/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { countOutbox } from '../../apps/mobile/src/lib/db/outbox';
import { OUTBOX_TABLE } from '../../apps/mobile/src/lib/db/schema/local';
import { readSyncMeta, SYNC_META_KEY } from '../../apps/mobile/src/lib/db/sync-meta';
import { failingDb } from '../../apps/mobile/src/lib/db/testing/failing-db';
import { openMigratedNodeDb } from '../../apps/mobile/src/lib/db/testing/node-local-db';
import { snapshotLocalDb } from '../../apps/mobile/src/lib/db/testing/snapshot';
import { CLIENT_RPC } from '../../apps/mobile/src/lib/sync/client-rpc.generated';
import { SYNC_RETRY_BASE_MS, SYNC_RETRY_MAX_MS } from '../../apps/mobile/src/lib/sync/constants';
import { SYNC_ERROR_KIND } from '../../apps/mobile/src/lib/sync/report-sync-error';
import { batchesOf, sentIds } from '../../apps/mobile/src/lib/sync/testing/recorded-batches';
import { type Row, SchemaDb } from './harness';
import {
  cleanInstall,
  differences,
  edit,
  loseFirstBatchAnswer,
  type Phone,
  type PhoneParts,
  startApp,
} from './phone';
import { logOf, settingsRow } from './write-path';

// Acceptance 2v, the first binding: a phone that worked without an account gets one and delivers what
// it holds, wherever it is interrupted. The phone is the production runtime with its own triggers,
// the server the replayed migrations behind the stand-ins (phone.ts, server-stand-in.ts). A killed
// app is a run left where it stands; the next one starts on the same database and stored session.

const APPLY = CLIENT_RPC.ApplyCommands.name;
const REGISTER = CLIENT_RPC.RegisterDevice.name;

/** The tables of the server that hold rows of a user. */
const SERVER_TABLES = [
  'auth.users',
  'public.user_settings',
  'public.devices',
  'public.account_phones',
  'public.command_log',
];

/** A clock one second later at each reading: the start's first row reads it first. */
const tickingClock = () => {
  let seconds = -1;
  return () => new Date(testIsoAt((seconds += 1)));
};

/** Longest real time a pass over the embedded database may take. */
const PASS_TIMEOUT_MS = 20_000;

const waitUntil = (reached: () => void): Promise<void> =>
  vi.waitFor(reached, { timeout: PASS_TIMEOUT_MS });

/** Runs the pass that is due now, until `reached` holds. */
const runUntil = async (phone: Phone, reached: () => void): Promise<void> => {
  phone.timers.advance(0);
  await waitUntil(reached);
};

const isEmptied = (phone: Phone) => () => {
  expect(countOutbox(phone.local)).toEqual({ pending: 0, refused: 0 });
  // The pass is over, and an idle phone waits for nothing.
  expect(phone.timers.pending()).toEqual([]);
};

const isBackingOff = (phone: Phone) => () => {
  expect(phone.timers.pending()).toContain(SYNC_RETRY_BASE_MS);
};

/** The start of the app after a kill, with the network there. */
const restart = (parts: PhoneParts): Phone => {
  const phone = startApp(parts);
  phone.runtime.sync.resume();
  return phone;
};

/** Every row of the server's user tables, as text. */
const serverText = async (db: SchemaDb): Promise<string> => {
  const rows = await Promise.all(
    SERVER_TABLES.map((table) => db.admin(`select t::text as row from ${table} t`)),
  );
  return JSON.stringify(rows);
};

const without = (row: Row | undefined, ...columns: readonly string[]): Row =>
  Object.fromEntries(Object.entries(row ?? {}).filter(([name]) => !columns.includes(name)));

describe('a clean install that worked without a network', () => {
  let db: SchemaDb;
  let parts: PhoneParts;
  let provisional: string;
  let dispatched: string[];

  /** The first run: a clean install, four changes, and the app killed before any network. */
  const workOffline = (local = openMigratedNodeDb()): void => {
    parts = cleanInstall(db, tickingClock(), local);
    const phone = startApp(parts);
    dispatched = [
      edit(phone, { theme: THEME_NAME.Night }),
      edit(phone, { weightUnit: 'lb' }),
      edit(phone, { theme: THEME_NAME.Clay }),
      edit(phone, { restTimerEnabled: false }),
    ];
    provisional = readSyncMeta(local, SYNC_META_KEY.ProvisionalOwnerId) ?? '';
    expect(provisional).not.toBe('');
    expect(parts.server.requests).toEqual([]);
  };

  beforeEach(async () => {
    db = await SchemaDb.create();
    workOffline();
  });
  afterEach(async () => db.close());

  /** One account holds the phone's data and its registration, and the phone holds nothing else. */
  const expectDelivered = async (phone: Phone, users: number): Promise<void> => {
    const account = phone.server.signedUp.at(-1) ?? '';
    expect(phone.server.signedUp).toHaveLength(users);
    expect(await db.admin('select id from auth.users order by id')).toEqual(
      phone.server.signedUp.map((id) => ({ id })),
    );
    expect(without(await settingsRow(db, account), 'created_at', 'updated_at', 'version')).toEqual({
      user_id: account,
      locale: LOCALE.Ru,
      theme: 'clay',
      theme_mode: 'system',
      timer_signal: 'vibration',
      weight_unit: 'lb',
      distance_unit: 'km',
      rest_timer_enabled: false,
      default_rest_sec: 90,
      client_ts: new Date(testIsoAt(4)),
    });
    expect(await db.admin('select user_id from public.user_settings')).toHaveLength(1);
    expect(await db.admin('select user_id from public.command_log')).toHaveLength(4);
    expect(await logOf(db, account)).toEqual(
      [...dispatched].sort().map((id) => ({ command_id: id, refusal_reason: null })),
    );
    expect(await db.admin('select id, user_id from public.devices')).toEqual([
      { id: TEST_ID.Device, user_id: account },
    ]);
    expect(await db.admin('select user_id, device_id from public.account_phones')).toEqual([
      { user_id: account, device_id: TEST_ID.Device },
    ]);
    expect(await differences(db, phone)).toEqual([]);
    expect(phone.store.getState().sync).toMatchObject({ pending: 0, refused: 0 });
    expect(readSyncMeta(phone.local, SYNC_META_KEY.UserId)).toBe(account);
    // The provisional id is nowhere: not on the phone, not on the server, in no request.
    expect(JSON.stringify(snapshotLocalDb(phone.local))).not.toContain(provisional);
    expect(await serverText(db)).not.toContain(provisional);
    expect(phone.server.requests.join()).not.toContain(provisional);
  };

  it('delivers every change under one account, in dispatch order', async () => {
    const phone = restart(parts);
    await runUntil(phone, isEmptied(phone));
    expect(phone.server.calls.map((call) => call.rpc)).toEqual([REGISTER, APPLY]);
    expect(sentIds(phone.server.calls)).toEqual(dispatched);
    expect(phone.reported).toEqual([]);
    await expectDelivered(phone, 1);
  });

  it('killed after the sign-up stored its session, before the phone was bound to it', async () => {
    const { storage, local, server } = parts;
    const setItem = storage.setItem.bind(storage);
    storage.setItem = async (key, value) => {
      await setItem(key, value);
      storage.holdRead(1);
    };
    const killed = restart(parts);
    await runUntil(killed, () => {
      expect(storage.heldReads()).toBe(1);
    });
    storage.setItem = setItem;
    expect(storage.session()).toMatchObject({ user: { id: server.signedUp[0] } });
    expect(readSyncMeta(local, SYNC_META_KEY.UserId)).toBeNull();
    const phone = restart(parts);
    await runUntil(phone, isEmptied(phone));
    await expectDelivered(phone, 1);
  });

  it('interrupted in the middle of the rewrite: the phone as before, then bound', async () => {
    const local = failingDb(openMigratedNodeDb());
    workOffline(local);
    const before = snapshotLocalDb(local);
    local.failOnce(`UPDATE ${OUTBOX_TABLE}`);
    const phone = restart(parts);
    await runUntil(phone, isBackingOff(phone));
    expect(snapshotLocalDb(local)).toEqual(before);
    expect(phone.server.calls).toEqual([]);
    expect(phone.reported).toEqual([SYNC_ERROR_KIND.Local]);
    phone.timers.advance(SYNC_RETRY_BASE_MS);
    await runUntil(phone, isEmptied(phone));
    await expectDelivered(phone, 1);
  });

  it('killed after a registration whose answer was lost: registered again, once', async () => {
    parts.server.loseNextAnswer();
    const killed = restart(parts);
    await runUntil(killed, isBackingOff(killed));
    const registered = await db.admin('select * from public.account_phones');
    expect(registered).toHaveLength(1);
    const phone = restart(parts);
    await runUntil(phone, isEmptied(phone));
    const [first, again, ...sends] = phone.server.calls;
    expect([first?.rpc, again?.rpc, ...sends.map((call) => call.rpc)]).toEqual([
      REGISTER,
      REGISTER,
      APPLY,
    ]);
    expect(again?.args).toEqual(first?.args);
    expect(await db.admin('select * from public.account_phones')).toEqual(registered);
    await expectDelivered(phone, 1);
  });

  it('killed after a batch whose answer was lost: the same commands again, known', async () => {
    loseFirstBatchAnswer(parts.server);
    const killed = restart(parts);
    await runUntil(killed, isBackingOff(killed));
    const committed = await settingsRow(db, parts.server.signedUp[0] ?? '');
    expect(committed).toMatchObject({ theme: 'clay' });
    const phone = restart(parts);
    await runUntil(phone, isEmptied(phone));
    expect(sentIds(phone.server.calls)).toEqual([...dispatched, ...dispatched]);
    const [, repeated] = batchesOf(phone.server.calls);
    expect(
      (repeated?.answer as ApplyCommandsAnswer).results.map((outcome) => outcome.duplicate),
    ).toEqual([true, true, true, true]);
    // Its row version too: the repeat wrote nothing.
    expect(await settingsRow(db, parts.server.signedUp[0] ?? '')).toEqual(committed);
    await expectDelivered(phone, 1);
  });

  it('a sign-up whose answer was lost: a second account holds everything, the first nothing', async () => {
    parts.server.loseNextSignUp();
    const killed = restart(parts);
    await runUntil(killed, isBackingOff(killed));
    expect(parts.storage.session()).toBeNull();
    const phone = restart(parts);
    await runUntil(phone, isEmptied(phone));
    await expectDelivered(phone, 2);
  });
});

describe('a phone without a network', () => {
  it('counts and shows each change, and sends them all once the network is there', async () => {
    const db = await SchemaDb.create();
    try {
      const parts = cleanInstall(db, tickingClock());
      parts.server.setOnline(false);
      const phone = restart(parts);
      const rests = [60, 75, 90, 105, 120];
      for (const [index, defaultRestSec] of rests.entries()) {
        edit(phone, { defaultRestSec });
        expect(phone.store.getState().settings).toMatchObject({ defaultRestSec });
        expect(phone.settings()).toMatchObject({ defaultRestSec });
        expect(phone.store.getState().sync).toMatchObject({ pending: index + 1, refused: 0 });
        // The sync tries meanwhile, and fails: a pass that ended waits for its next try.
        const tries = parts.server.requests.length;
        phone.timers.advance(SYNC_RETRY_MAX_MS);
        await waitUntil(() => {
          expect(parts.server.requests.length).toBe(tries + 1);
          expect(phone.timers.pending()).toEqual([SYNC_RETRY_BASE_MS * 2 ** index]);
        });
        expect(phone.store.getState().sync).toMatchObject({ pending: index + 1, refused: 0 });
      }
      expect(phone.reported).toEqual([SYNC_ERROR_KIND.Send]);
      parts.server.setOnline(true);
      phone.timers.advance(SYNC_RETRY_MAX_MS);
      await waitUntil(isEmptied(phone));
      expect(phone.store.getState().sync).toMatchObject({ pending: 0, refused: 0 });
      expect(await settingsRow(db, parts.server.signedUp[0] ?? '')).toMatchObject({
        default_rest_sec: 120,
      });
      expect(await differences(db, phone)).toEqual([]);
      // One failure, however many tries: it was reported once, and its end is no report.
      expect(phone.reported).toEqual([SYNC_ERROR_KIND.Send]);
    } finally {
      await db.close();
    }
  });
});
