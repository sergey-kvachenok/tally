import type { LocalDb } from '../db/local-db';
import { readSyncMeta, SYNC_META_KEY, writeSyncMeta } from '../db/sync-meta';

// Anonymous sign-in with a stable id: the persisted session is reused; a first launch signs
// in once. Offline, the user id stored in sync_meta by an earlier launch keeps the app usable.

/** The part of supabase.auth the bootstrap needs (mocked in tests). */
export type AuthApi = {
  getSession(): Promise<{ data: { session: { user: { id: string } } | null } }>;
  signInAnonymously(): Promise<{ data: { user: { id: string } | null }; error: unknown }>;
};

export type SessionResult =
  | { readonly ok: true; readonly userId: string; readonly signedIn: boolean }
  | { readonly ok: false; readonly detail: string };

const sessionUserId = async (auth: AuthApi): Promise<string | null> => {
  try {
    const { data } = await auth.getSession();
    return data.session?.user.id ?? null;
  } catch {
    return null; // an unreadable stored session is treated as none: sign in again
  }
};

const signIn = async (auth: AuthApi): Promise<string | Error> => {
  try {
    const { data, error } = await auth.signInAnonymously();
    if (data.user) return data.user.id;
    return error instanceof Error ? error : new Error('anonymous sign-in returned no user');
  } catch (error) {
    return error instanceof Error ? error : new Error(String(error));
  }
};

export const ensureSession = async (auth: AuthApi, db: LocalDb): Promise<SessionResult> => {
  const existing = await sessionUserId(auth);
  const signed = existing ?? (await signIn(auth));
  if (typeof signed === 'string') {
    writeSyncMeta(db, SYNC_META_KEY.UserId, signed);
    return { ok: true, userId: signed, signedIn: true };
  }
  const known = readSyncMeta(db, SYNC_META_KEY.UserId);
  if (known !== null) return { ok: true, userId: known, signedIn: false };
  return { ok: false, detail: `first launch needs a network: ${signed.message}` };
};
