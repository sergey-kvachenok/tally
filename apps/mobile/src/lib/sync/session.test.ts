import { TEST_ID } from '@tally/shared/testing';
import { describe, expect, it } from 'vitest';

import { readSyncMeta, SYNC_META_KEY, writeSyncMeta } from '../db/sync-meta';
import { openMigratedNodeDb } from '../db/testing/node-local-db';
import { type AuthApi, ensureSession } from './session';
import { manualTimers, settle } from './testing/manual-timers';

type FakeAuth = AuthApi & { signIns: number };

const auth = (sessionUser: string | null, signInUser: string | null): FakeAuth => {
  const api: FakeAuth = {
    signIns: 0,
    getSession: () =>
      Promise.resolve(
        sessionUser
          ? { data: { session: { user: { id: sessionUser } } }, error: null }
          : { data: { session: null }, error: null },
      ),
    signInAnonymously: () => {
      api.signIns += 1;
      return Promise.resolve({
        data: { user: signInUser ? { id: signInUser } : null },
        error: signInUser ? null : new Error('offline'),
      });
    },
  };
  return api;
};

describe('ensureSession, first launch', () => {
  it('signs in anonymously once and stores the user id', async () => {
    const db = openMigratedNodeDb();
    const api = auth(null, TEST_ID.User);
    expect(await ensureSession(api, db, manualTimers())).toEqual({
      ok: true,
      userId: TEST_ID.User,
    });
    expect(api.signIns).toBe(1);
    expect(readSyncMeta(db, SYNC_META_KEY.UserId)).toBe(TEST_ID.User);
  });

  it('takes a persisted session without signing in', async () => {
    const api = auth(TEST_ID.User, null);
    expect(await ensureSession(api, openMigratedNodeDb(), manualTimers())).toMatchObject({
      ok: true,
    });
    expect(api.signIns).toBe(0);
  });

  it('fails loudly without a network', async () => {
    expect(
      await ensureSession(auth(null, null), openMigratedNodeDb(), manualTimers()),
    ).toMatchObject({
      ok: false,
    });
  });
});

describe('ensureSession when the persisted session cannot be read', () => {
  it('fails at the request deadline of a getSession that never settles, without a sign-in', async () => {
    const timers = manualTimers();
    const api = auth(null, TEST_ID.OtherUser);
    api.getSession = () => new Promise<never>(() => undefined);
    const db = openMigratedNodeDb();
    const started = ensureSession(api, db, timers);
    await settle();
    timers.runNext();
    expect(await started).toMatchObject({ ok: false });
    expect(api.signIns).toBe(0);
    expect(readSyncMeta(db, SYNC_META_KEY.UserId)).toBeNull();
    expect(timers.pending()).toEqual([]);
  });

  it.each([
    ['throws', () => Promise.reject(new Error('storage locked'))],
    ['answers an error', () => Promise.resolve({ data: { session: null }, error: new Error('x') })],
  ])('fails without a sign-in when getSession %s', async (_, getSession) => {
    const api = auth(null, TEST_ID.OtherUser);
    api.getSession = getSession;
    expect(await ensureSession(api, openMigratedNodeDb(), manualTimers())).toMatchObject({
      ok: false,
    });
    expect(api.signIns).toBe(0);
  });

  it('fails at the request deadline of a sign-in that never settles', async () => {
    const timers = manualTimers();
    const api = auth(null, null);
    api.signInAnonymously = () => new Promise<never>(() => undefined);
    const started = ensureSession(api, openMigratedNodeDb(), timers);
    await settle();
    timers.runNext();
    expect(await started).toMatchObject({ ok: false });
    expect(timers.pending()).toEqual([]);
  });
});

describe('ensureSession with a stored user id', () => {
  it.each([
    ['no session', null],
    ["another user's session", TEST_ID.OtherUser],
  ])('%s: never a new sign-in, the stored id kept', async (_, sessionUser) => {
    const db = openMigratedNodeDb();
    writeSyncMeta(db, SYNC_META_KEY.UserId, TEST_ID.User);
    const api = auth(sessionUser, TEST_ID.OtherUser);
    expect(await ensureSession(api, db, manualTimers())).toEqual({
      ok: true,
      userId: TEST_ID.User,
    });
    expect(api.signIns).toBe(0);
    expect(readSyncMeta(db, SYNC_META_KEY.UserId)).toBe(TEST_ID.User);
  });
});
