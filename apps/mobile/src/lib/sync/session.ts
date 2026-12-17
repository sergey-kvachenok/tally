import type { LocalDb } from '../db/local-db';
import { readSyncMeta, SYNC_META_KEY, writeSyncMeta } from '../db/sync-meta';
import type { Timers } from '../runtime/system-timers';
import { withinDeadline } from './request-timeout';

// Anonymous sign-in with a stable id. Only a first launch (no user id in sync_meta) signs in;
// once a user id is stored, the phone never signs in anew and never changes that id: a new
// anonymous sign-in would be a new, empty account. Only an answer that says no session is
// persisted leads to the anonymous sign-in: a lookup that timed out, threw or answered an error
// cannot tell "absent" from "unreadable", so the start fails and the next start asks again.
// Each auth call's wait ends at the request deadline (request-timeout.ts).

/**
 * A getSession answer as supabase-js types it: a session comes only without an error, so an
 * answer carrying both cannot be represented.
 */
type SessionAnswer =
  | {
      readonly data: { readonly session: { readonly user: { readonly id: string } } };
      readonly error: null;
    }
  | { readonly data: { readonly session: null }; readonly error: unknown };

/** The part of supabase.auth the session needs (mocked in tests). */
export type AuthApi = {
  getSession(): Promise<SessionAnswer>;
  signInAnonymously(): Promise<{ data: { user: { id: string } | null }; error: unknown }>;
};

type SessionResult =
  { readonly ok: true; readonly userId: string } | { readonly ok: false; readonly detail: string };

const messageOf = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

const errorOf = (error: unknown): Error =>
  error instanceof Error ? error : new Error(messageOf(error));

/** The persisted session's user, null only when the answer says none is persisted. */
const persistedUserId = async (auth: AuthApi, timers: Timers): Promise<string | null | Error> => {
  try {
    const { data, error } = await withinDeadline(() => auth.getSession(), timers);
    if (data.session !== null) return data.session.user.id;
    return error == null ? null : errorOf(error);
  } catch (error) {
    return errorOf(error);
  }
};

const firstSignIn = async (auth: AuthApi, timers: Timers): Promise<string | Error> => {
  const persisted = await persistedUserId(auth, timers);
  if (persisted !== null) return persisted;
  try {
    const { data, error } = await withinDeadline(() => auth.signInAnonymously(), timers);
    if (data.user) return data.user.id;
    return error instanceof Error ? error : new Error('anonymous sign-in returned no user');
  } catch (error) {
    return errorOf(error);
  }
};

/** The user of this phone: the stored one (never replaced), or a first sign-in. */
export const ensureSession = async (
  auth: AuthApi,
  db: LocalDb,
  timers: Timers,
): Promise<SessionResult> => {
  const known = readSyncMeta(db, SYNC_META_KEY.UserId);
  if (known !== null) return { ok: true, userId: known };
  const signed = await firstSignIn(auth, timers);
  if (typeof signed !== 'string') {
    return { ok: false, detail: `first launch needs a network: ${signed.message}` };
  }
  writeSyncMeta(db, SYNC_META_KEY.UserId, signed);
  return { ok: true, userId: signed };
};
