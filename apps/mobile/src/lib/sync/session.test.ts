import { TEST_ID } from '@tally/shared/testing';
import { describe, expect, it } from 'vitest';

import { readSyncMeta, SYNC_META_KEY, writeSyncMeta } from '../db/sync-meta';
import { openMigratedNodeDb } from '../db/testing/node-local-db';
import { type AuthApi, ensureSession } from './session';

const auth = (
  sessionUser: string | null,
  signInUser: string | null,
): AuthApi & { signIns: number } => {
  const api = {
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

describe('ensureSession', () => {
  it('reuses the persisted session without signing in again', async () => {
    const db = openMigratedNodeDb();
    const api = auth(TEST_ID.User, null);
    expect(await ensureSession(api, db)).toEqual({
      ok: true,
      userId: TEST_ID.User,
      signedIn: true,
    });
    expect(api.signIns).toBe(0);
    expect(readSyncMeta(db, SYNC_META_KEY.UserId)).toBe(TEST_ID.User);
  });

  it('signs in anonymously once on first launch', async () => {
    const db = openMigratedNodeDb();
    const api = auth(null, TEST_ID.User);
    expect(await ensureSession(api, db)).toMatchObject({ ok: true, userId: TEST_ID.User });
    expect(api.signIns).toBe(1);
  });

  it('keeps working offline with the stored user id; fails loudly on an offline first launch', async () => {
    const db = openMigratedNodeDb();
    expect(await ensureSession(auth(null, null), db)).toMatchObject({ ok: false });
    writeSyncMeta(db, SYNC_META_KEY.UserId, TEST_ID.User);
    expect(await ensureSession(auth(null, null), db)).toEqual({
      ok: true,
      userId: TEST_ID.User,
      signedIn: false,
    });
  });
});
