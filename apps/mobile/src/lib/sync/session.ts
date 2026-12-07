import { isAuthRetryableFetchError } from '@supabase/supabase-js';

import type { LocalDb } from '../db/local-db';
import { readSyncMeta, SYNC_META_KEY, writeSyncMeta } from '../db/sync-meta';

// Anonymous sign-in with a stable id. Only a first launch (no user id in sync_meta) signs in;
// once a user id is stored, the phone never signs in anew and never changes that id: a new
// anonymous sign-in would be a new, empty account. A stored user without its session is
// signed out: sync stops, the data stays on the phone, and "Sign in again" only checks the
// same persisted session again (supabase-js refreshes it when it still can).

/** The part of supabase.auth the session needs (mocked in tests). */
export type AuthApi = {
  getSession(): Promise<{
    data: { session: { user: { id: string }; access_token: string } | null };
    error?: unknown;
  }>;
  signInAnonymously(): Promise<{ data: { user: { id: string } | null }; error: unknown }>;
  onAuthStateChange(callback: (event: string) => void): {
    data: { subscription: { unsubscribe: () => void } };
  };
};

export const SESSION_STATE = {
  /** The stored user's session is there. */
  Active: 'active',
  /** It could not be checked (no network): kept, checked again before the next send. */
  Unreachable: 'unreachable',
  /** It is gone (or another user's): sync stops until it comes back. */
  SignedOut: 'signed_out',
} as const;
export type SessionState = (typeof SESSION_STATE)[keyof typeof SESSION_STATE];

/** supabase-js's event when it removed the session (a refresh token it cannot use). */
const SIGNED_OUT_EVENT = 'SIGNED_OUT';

export type SessionResult =
  | { readonly ok: true; readonly userId: string; readonly state: SessionState }
  | { readonly ok: false; readonly detail: string };

const messageOf = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

/** Whether the persisted session belongs to `userId`. Never rejects. */
export const checkSession = async (auth: AuthApi, userId: string): Promise<SessionState> => {
  try {
    const { data, error } = await auth.getSession();
    const id = data.session?.user.id ?? null;
    if (id === userId) return SESSION_STATE.Active;
    if (id === null && isAuthRetryableFetchError(error)) return SESSION_STATE.Unreachable;
    return SESSION_STATE.SignedOut;
  } catch (error) {
    return isAuthRetryableFetchError(error) ? SESSION_STATE.Unreachable : SESSION_STATE.SignedOut;
  }
};

/**
 * The access token of the persisted session when it is the stored user's, else null: the
 * gateway takes it before every call and sends it itself (session-gateway.ts). Never rejects.
 */
export const sessionTokenOf = async (auth: AuthApi, userId: string): Promise<string | null> => {
  try {
    const { data } = await auth.getSession();
    return data.session?.user.id === userId ? data.session.access_token : null;
  } catch {
    return null; // an unreadable session is no session: the call fails and is retried
  }
};

const persistedUserId = async (auth: AuthApi): Promise<string | null> => {
  try {
    const { data } = await auth.getSession();
    return data.session?.user.id ?? null;
  } catch {
    return null; // an unreadable stored session on a first launch: a fresh sign-in replaces it
  }
};

const firstSignIn = async (auth: AuthApi): Promise<string | Error> => {
  const persisted = await persistedUserId(auth);
  if (persisted !== null) return persisted;
  try {
    const { data, error } = await auth.signInAnonymously();
    if (data.user) return data.user.id;
    return error instanceof Error ? error : new Error('anonymous sign-in returned no user');
  } catch (error) {
    return error instanceof Error ? error : new Error(messageOf(error));
  }
};

/** The user of this phone: the stored one (never replaced), or a first sign-in. */
export const ensureSession = async (auth: AuthApi, db: LocalDb): Promise<SessionResult> => {
  const known = readSyncMeta(db, SYNC_META_KEY.UserId);
  if (known !== null) return { ok: true, userId: known, state: await checkSession(auth, known) };
  const signed = await firstSignIn(auth);
  if (typeof signed !== 'string') {
    return { ok: false, detail: `first launch needs a network: ${signed.message}` };
  }
  writeSyncMeta(db, SYNC_META_KEY.UserId, signed);
  return { ok: true, userId: signed, state: SESSION_STATE.Active };
};

/** Calls `onSignedOut` when supabase-js drops the session; returns the unsubscribe. */
export const watchSignedOut = (auth: AuthApi, onSignedOut: () => void): (() => void) => {
  const { data } = auth.onAuthStateChange((event) => {
    if (event === SIGNED_OUT_EVENT) onSignedOut();
  });
  return () => {
    data.subscription.unsubscribe();
  };
};
