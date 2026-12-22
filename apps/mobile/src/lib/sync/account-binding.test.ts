import { COMMAND_KIND, toSentCommand } from '@tally/shared/commands';
import { makeCommand, TEST_ID, testUuid } from '@tally/shared/testing';
import { describe, expect, it } from 'vitest';

import { enqueueCommand } from '../db/outbox';
import { OUTBOX_COLUMN, OUTBOX_TABLE } from '../db/schema/local';
import { readSyncMeta, SYNC_META_KEY, SYNC_META_TABLE, writeSyncMeta } from '../db/sync-meta';
import { failingDb, INJECTED_FAILURE } from '../db/testing/failing-db';
import { openMigratedNodeDb } from '../db/testing/node-local-db';
import { snapshotLocalDb } from '../db/testing/snapshot';
import { createBinding } from './account-binding';
import { REQUEST_TIMEOUT_MS } from './constants';
import { SYNC_CLASS } from './outcome-class';
import {
  type Answer,
  controlledFetch,
  expiredSession,
  jsonResponse,
  memoryStorage,
  persistedSession,
  testServerClient,
} from './testing/controlled-server';
import { manualTimers, settle } from './testing/manual-timers';

// The first binding (account-binding.ts) through the real supabase-js client: its sign-up and its
// own persistence of the session, over a fetch and a storage the test controls.

const signedUp: Answer = () => jsonResponse(200, persistedSession(TEST_ID.User));
const offline: Answer = () => Promise.reject(new TypeError('offline'));

const setup = async (options: { answer?: Answer; session?: object } = {}) => {
  const db = failingDb(openMigratedNodeDb());
  writeSyncMeta(db, SYNC_META_KEY.ProvisionalOwnerId, testUuid(700));
  const storage = memoryStorage();
  storage.setSession(options.session ?? null);
  const wire = { answer: options.answer ?? signedUp };
  const server = controlledFetch((request) => wire.answer(request));
  const timers = manualTimers();
  const client = testServerClient(storage, server.fetch, timers);
  // The client's own start-up read, so the test can count the reads after it.
  await client.auth.getSession();
  const app = { active: true };
  const bound: string[] = [];
  const ensureBound = createBinding({
    db,
    client,
    timers,
    isActive: () => app.active,
    onBound: (userId) => bound.push(userId),
  });
  return { db, storage, wire, server, timers, app, bound, ensureBound };
};

describe('the first binding', () => {
  it('signs up once and binds to the session read back; later calls ask nothing', async () => {
    const { db, server, bound, ensureBound } = await setup();
    expect(await ensureBound()).toEqual({ ok: true, userId: TEST_ID.User, isNew: true });
    expect(readSyncMeta(db, SYNC_META_KEY.UserId)).toBe(TEST_ID.User);
    expect(readSyncMeta(db, SYNC_META_KEY.ProvisionalOwnerId)).toBeNull();
    expect(await ensureBound()).toEqual({ ok: true, userId: TEST_ID.User, isNew: false });
    expect(server.requests.map((request) => request.isSignUp)).toEqual([true]);
    expect(bound).toEqual([TEST_ID.User, TEST_ID.User]);
  });

  it('takes a persisted anonymous session without a sign-up', async () => {
    const { server, ensureBound } = await setup({ session: persistedSession(TEST_ID.User) });
    expect(await ensureBound()).toMatchObject({ ok: true, userId: TEST_ID.User });
    expect(server.requests).toEqual([]);
  });

  it('never binds to a session that is not anonymous', async () => {
    const session = persistedSession(TEST_ID.User);
    const { db, server, ensureBound } = await setup({
      session: { ...session, user: { ...session.user, is_anonymous: false } },
    });
    const before = snapshotLocalDb(db);
    expect(await ensureBound()).toMatchObject({ ok: false, cls: SYNC_CLASS.ForeignSession });
    expect(snapshotLocalDb(db)).toEqual(before);
    expect(server.requests).toEqual([]);
  });

  it('never signs up again once the user is stored, whatever the session', async () => {
    const { db, server, ensureBound } = await setup();
    writeSyncMeta(db, SYNC_META_KEY.UserId, TEST_ID.User);
    expect(await ensureBound()).toEqual({ ok: true, userId: TEST_ID.User, isNew: false });
    expect(server.requests).toEqual([]);
  });

  it('does not sign up in the background', async () => {
    const { storage, app, server, ensureBound } = await setup();
    const release = storage.holdRead(1);
    const binding = ensureBound();
    await settle();
    app.active = false;
    release();
    expect(await binding).toMatchObject({ ok: false, cls: SYNC_CLASS.Inactive });
    expect(server.requests).toEqual([]);
  });
});

describe('a sign-up that gives no session', () => {
  it.each([
    ['no network', offline, SYNC_CLASS.Network],
    [
      'a refusal',
      () => jsonResponse(422, { code: 'anonymous_provider_disabled', message: 'disabled' }),
      SYNC_CLASS.Retry,
    ],
    ['an answer without a session', () => jsonResponse(200, {}), SYNC_CLASS.Malformed],
  ])(
    '%s: one sign-up per call, the phone as before, and the next call tries again',
    async (...c) => {
      const [, answer, cls] = c;
      const { db, wire, server, ensureBound } = await setup({ answer });
      const before = snapshotLocalDb(db);
      expect(await ensureBound()).toMatchObject({ ok: false, cls });
      expect(server.signUps()).toHaveLength(1);
      expect(snapshotLocalDb(db)).toEqual(before);
      wire.answer = signedUp;
      expect(await ensureBound()).toMatchObject({ ok: true });
      expect(server.signUps()).toHaveLength(2);
    },
  );
});

describe('a session that cannot be read', () => {
  it('that never comes: ends at the deadline, without a sign-up', async () => {
    const { storage, server, timers, ensureBound } = await setup();
    storage.holdRead(1);
    const binding = ensureBound();
    await settle();
    timers.advance(REQUEST_TIMEOUT_MS);
    expect(await binding).toMatchObject({ ok: false, cls: SYNC_CLASS.Network });
    expect(server.requests).toEqual([]);
  });

  it('that throws: no sign-up', async () => {
    const { storage, server, ensureBound } = await setup();
    storage.getItem = () => Promise.reject(new Error('storage locked'));
    expect(await ensureBound()).toMatchObject({ ok: false, cls: SYNC_CLASS.Network });
    expect(server.requests).toEqual([]);
  });

  it('for lack of network to refresh it: no sign-up, the session kept', async () => {
    const { storage, server, timers, ensureBound } = await setup({ answer: offline });
    storage.setSession(expiredSession(TEST_ID.User));
    const binding = ensureBound();
    await settle();
    timers.advance(REQUEST_TIMEOUT_MS);
    expect(await binding).toMatchObject({ ok: false, cls: SYNC_CLASS.Network });
    expect(server.signUps()).toEqual([]);
    expect(storage.session()).toEqual(expiredSession(TEST_ID.User));
  });
});

describe('a sign-up that has not settled when the wait for it ends', () => {
  /** The server answered, and the SDK is still storing the session at the end of the wait. */
  const stalled = async () => {
    const context = await setup();
    const store = context.storage.holdWrite();
    const first = context.ensureBound();
    await settle();
    return { ...context, first, store };
  };
  const endWait = ({ timers }: { timers: { advance: (ms: number) => void } }) => {
    timers.advance(REQUEST_TIMEOUT_MS);
  };

  it('is waited for by the next call, never repeated; the session it stored is the phone’s', async () => {
    const context = await stalled();
    const { db, server, first, store, ensureBound } = context;
    endWait(context);
    expect(await first).toMatchObject({ ok: false, cls: SYNC_CLASS.Network });
    const second = ensureBound();
    await settle();
    endWait(context);
    expect(await second).toMatchObject({ ok: false, cls: SYNC_CLASS.Network });
    const third = ensureBound();
    await settle();
    store();
    expect(await third).toEqual({ ok: true, userId: TEST_ID.User, isNew: true });
    expect(readSyncMeta(db, SYNC_META_KEY.UserId)).toBe(TEST_ID.User);
    expect(server.signUps()).toHaveLength(1);
  });

  it('binds at once when its session is stored already, though its promise still hangs', async () => {
    const context = await stalled();
    context.storage.setSession(persistedSession(TEST_ID.User));
    endWait(context);
    expect(await context.first).toMatchObject({ ok: true, userId: TEST_ID.User });
    expect(context.server.signUps()).toHaveLength(1);
  });

  it('settling while the next call reads the session starts no second sign-up', async () => {
    const context = await stalled();
    const { storage, server, first, store, ensureBound } = context;
    endWait(context);
    await first;
    // The read began before the session was stored, and ends after the sign-up settled.
    const releaseRead = storage.holdRead(1, { stale: true });
    const second = ensureBound();
    await settle();
    store();
    await settle();
    releaseRead();
    expect(await second).toMatchObject({ ok: true, userId: TEST_ID.User });
    expect(server.signUps()).toHaveLength(1);
  });
});

describe('a phone that cannot be rewritten', () => {
  it('is left as it was, and the next call binds it to the same session', async () => {
    const { db, server, bound, ensureBound } = await setup();
    const before = snapshotLocalDb(db);
    db.failOnce(`DELETE FROM ${SYNC_META_TABLE}`);
    await expect(ensureBound()).rejects.toThrow(INJECTED_FAILURE);
    expect(snapshotLocalDb(db)).toEqual(before);
    expect(bound).toEqual([]);
    expect(await ensureBound()).toMatchObject({ ok: true, userId: TEST_ID.User });
    expect(server.signUps()).toHaveLength(1);
  });

  it('with an outbox it cannot read: held as local corruption', async () => {
    const { db, bound, ensureBound } = await setup();
    enqueueCommand(db, toSentCommand(makeCommand(COMMAND_KIND.UpdateSettings, {}), []));
    db.run(`UPDATE ${OUTBOX_TABLE} SET ${OUTBOX_COLUMN.envelope} = '{'`);
    expect(await ensureBound()).toMatchObject({ ok: false, cls: SYNC_CLASS.LocalCorrupt });
    expect(bound).toEqual([]);
  });
});
