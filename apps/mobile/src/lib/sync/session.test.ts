import { AuthRetryableFetchError } from '@supabase/supabase-js';
import { TEST_ID } from '@tally/shared/testing';
import { describe, expect, it } from 'vitest';

import { readSyncMeta, SYNC_META_KEY, writeSyncMeta } from '../db/sync-meta';
import { openMigratedNodeDb } from '../db/testing/node-local-db';
import {
  type AuthApi,
  ensureSession,
  SESSION_STATE,
  sessionTokenOf,
  watchSignedOut,
} from './session';

type FakeAuth = AuthApi & { signIns: number; emit: (event: string) => void };

const auth = (
  sessionUser: string | null,
  signInUser: string | null,
  sessionError: unknown = null,
): FakeAuth => {
  let listener: ((event: string) => void) | null = null;
  const api: FakeAuth = {
    signIns: 0,
    getSession: () =>
      Promise.resolve({
        data: {
          session: sessionUser
            ? { user: { id: sessionUser }, access_token: `token-${sessionUser}` }
            : null,
        },
        error: sessionError,
      }),
    signInAnonymously: () => {
      api.signIns += 1;
      return Promise.resolve({
        data: { user: signInUser ? { id: signInUser } : null },
        error: signInUser ? null : new Error('offline'),
      });
    },
    onAuthStateChange: (callback) => {
      listener = callback;
      return { data: { subscription: { unsubscribe: () => (listener = null) } } };
    },
    emit: (event) => listener?.(event),
  };
  return api;
};

/** A phone that signed in before: its user id is in sync_meta. */
const known = () => {
  const db = openMigratedNodeDb();
  writeSyncMeta(db, SYNC_META_KEY.UserId, TEST_ID.User);
  return db;
};

describe('ensureSession, first launch', () => {
  it('signs in anonymously once and stores the user id', async () => {
    const db = openMigratedNodeDb();
    const api = auth(null, TEST_ID.User);
    expect(await ensureSession(api, db)).toEqual({
      ok: true,
      userId: TEST_ID.User,
      state: SESSION_STATE.Active,
    });
    expect(api.signIns).toBe(1);
    expect(readSyncMeta(db, SYNC_META_KEY.UserId)).toBe(TEST_ID.User);
  });

  it('takes a persisted session without signing in', async () => {
    const api = auth(TEST_ID.User, null);
    expect(await ensureSession(api, openMigratedNodeDb())).toMatchObject({ ok: true });
    expect(api.signIns).toBe(0);
  });

  it('fails loudly without a network', async () => {
    expect(await ensureSession(auth(null, null), openMigratedNodeDb())).toMatchObject({
      ok: false,
    });
  });
});

describe('ensureSession with a stored user id', () => {
  it('is active when the persisted session is that user', async () => {
    const api = auth(TEST_ID.User, TEST_ID.OtherUser);
    expect(await ensureSession(api, known())).toEqual({
      ok: true,
      userId: TEST_ID.User,
      state: SESSION_STATE.Active,
    });
    expect(api.signIns).toBe(0);
  });

  it.each([
    ['no session', null],
    ["another user's session", TEST_ID.OtherUser],
  ])('%s: signed out, never a new sign-in, the stored id kept', async (_, sessionUser) => {
    const db = known();
    const api = auth(sessionUser, TEST_ID.OtherUser);
    expect(await ensureSession(api, db)).toEqual({
      ok: true,
      userId: TEST_ID.User,
      state: SESSION_STATE.SignedOut,
    });
    expect(api.signIns).toBe(0);
    expect(readSyncMeta(db, SYNC_META_KEY.UserId)).toBe(TEST_ID.User);
  });

  it('a session that could not be refreshed for lack of network is unreachable', async () => {
    const api = auth(null, TEST_ID.OtherUser, new AuthRetryableFetchError('offline', 0));
    expect(await ensureSession(api, known())).toMatchObject({
      state: SESSION_STATE.Unreachable,
    });
    expect(api.signIns).toBe(0);
  });
});

describe('sessionTokenOf (taken before every call to the server)', () => {
  it("gives the access token of the stored user's own session only", async () => {
    const userId = TEST_ID.User;
    expect(await sessionTokenOf(auth(userId, null), userId)).toBe(`token-${userId}`);
    expect(await sessionTokenOf(auth(TEST_ID.OtherUser, null), userId)).toBeNull();
    expect(await sessionTokenOf(auth(null, null), userId)).toBeNull();
  });
});

describe('watchSignedOut', () => {
  it('fires on SIGNED_OUT only, until unsubscribed', () => {
    const api = auth(TEST_ID.User, null);
    let lost = 0;
    const stop = watchSignedOut(api, () => (lost += 1));
    api.emit('TOKEN_REFRESHED');
    api.emit('SIGNED_OUT');
    stop();
    api.emit('SIGNED_OUT');
    expect(lost).toBe(1);
  });
});
