import type { LocalDb } from '../db/local-db';
import { readSyncMeta, SYNC_META_KEY, writeSyncMeta } from '../db/sync-meta';

// Anonymous sign-in with a stable id. Only a first launch (no user id in sync_meta) signs in;
// once a user id is stored, the phone never signs in anew and never changes that id: a new
// anonymous sign-in would be a new, empty account.

/** The part of supabase.auth the session needs (mocked in tests). */
export type AuthApi = {
  getSession(): Promise<{ data: { session: { user: { id: string } } | null } }>;
  signInAnonymously(): Promise<{ data: { user: { id: string } | null }; error: unknown }>;
};

export type SessionResult =
  { readonly ok: true; readonly userId: string } | { readonly ok: false; readonly detail: string };

const messageOf = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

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
  if (known !== null) return { ok: true, userId: known };
  const signed = await firstSignIn(auth);
  if (typeof signed !== 'string') {
    return { ok: false, detail: `first launch needs a network: ${signed.message}` };
  }
  writeSyncMeta(db, SYNC_META_KEY.UserId, signed);
  return { ok: true, userId: signed };
};
