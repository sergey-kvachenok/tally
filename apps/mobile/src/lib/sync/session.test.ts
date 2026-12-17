import { TEST_ID } from '@tally/shared/testing';
import { describe, expect, it } from 'vitest';

import { readSyncMeta, SYNC_META_KEY, writeSyncMeta } from '../db/sync-meta';
import { openMigratedNodeDb } from '../db/testing/node-local-db';
import { type AuthApi, ensureSession } from './session';

type FakeAuth = AuthApi & { signIns: number };

const auth = (sessionUser: string | null, signInUser: string | null): FakeAuth => {
  const api: FakeAuth = {
    signIns: 0,
    getSession: () =>
      Promise.resolve({ data: { session: sessionUser ? { user: { id: sessionUser } } : null } }),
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
    expect(await ensureSession(api, db)).toEqual({ ok: true, userId: TEST_ID.User });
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
  it.each([
    ['no session', null],
    ["another user's session", TEST_ID.OtherUser],
  ])('%s: never a new sign-in, the stored id kept', async (_, sessionUser) => {
    const db = openMigratedNodeDb();
    writeSyncMeta(db, SYNC_META_KEY.UserId, TEST_ID.User);
    const api = auth(sessionUser, TEST_ID.OtherUser);
    expect(await ensureSession(api, db)).toEqual({ ok: true, userId: TEST_ID.User });
    expect(api.signIns).toBe(0);
    expect(readSyncMeta(db, SYNC_META_KEY.UserId)).toBe(TEST_ID.User);
  });
});
