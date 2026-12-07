import { isAuthRetryableFetchError } from '@supabase/supabase-js';
import { TEST_ID } from '@tally/shared/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { REQUEST_TIMEOUT_MS } from './constants';
import { checkSession, SESSION_STATE } from './session';
import { SYSTEM_TIMERS } from '../runtime/system-timers';
import { DEAD_LINK, deadLinkClient } from './testing/hanging-client';

// Pins supabase-js (auth-js) on a refresh that times out, so an upgrade cannot quietly turn
// a slow network into a lost session: the stored session expired, its refresh gets headers
// and then a body that never ends; the request times out, getSession settles with a
// retryable error (and so does the next one), the session stays in storage, no SIGNED_OUT
// event fires, and checkSession says Unreachable (sync waits; nothing is signed out).
// Fake timers drive the request timeout and auth-js's own clock and backoff alike.

const STORAGE_KEY = 'tally-test-auth';
const EXPIRED_AT_S = 1_000;

const storedSession = JSON.stringify({
  access_token: 'expired-access-token',
  refresh_token: 'refresh-token',
  token_type: 'bearer',
  expires_in: 3_600,
  expires_at: EXPIRED_AT_S,
  user: { id: TEST_ID.User },
});

const memoryStorage = () => {
  const items = new Map<string, string>([[STORAGE_KEY, storedSession]]);
  return {
    items,
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => {
      items.set(key, value);
    },
    removeItem: (key: string) => {
      items.delete(key);
    },
  };
};

/** Resolves `run` while fake time passes in steps of the request timeout. */
const settleWithin = async <T>(run: Promise<T>): Promise<T> => {
  const progress = { done: false };
  const tracked = run.finally(() => {
    progress.done = true;
  });
  for (let step = 0; step < 10 && !progress.done; step += 1) {
    await vi.advanceTimersByTimeAsync(REQUEST_TIMEOUT_MS);
  }
  return tracked;
};

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('a session refresh whose answer never ends', () => {
  it('times out as a retryable error and keeps the session', async () => {
    const storage = memoryStorage();
    const client = deadLinkClient(DEAD_LINK.StalledBody, SYSTEM_TIMERS, {
      storage,
      storageKey: STORAGE_KEY,
      persistSession: true,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    });
    const events: string[] = [];
    client.auth.onAuthStateChange((event) => events.push(event));
    const first = await settleWithin(client.auth.getSession());
    expect(first.data.session).toBeNull();
    expect(isAuthRetryableFetchError(first.error)).toBe(true);
    const second = await settleWithin(client.auth.getSession());
    expect(isAuthRetryableFetchError(second.error)).toBe(true);
    expect(storage.items.get(STORAGE_KEY)).toBe(storedSession);
    expect(events).not.toContain('SIGNED_OUT');
    const state = await settleWithin(checkSession(client.auth, TEST_ID.User));
    expect(state).toBe(SESSION_STATE.Unreachable);
  });
});
