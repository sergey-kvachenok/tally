import { isAuthRetryableFetchError, type Session } from '@supabase/supabase-js';

import { errorDetail } from '../errors/error-detail';
import type { Timers } from '../runtime/system-timers';
import type { ServerClient } from './create-supabase-client';
import { withinDeadline } from './request-timeout';

// The one reading of the session the phone persisted: before every call (server-call.ts) and while
// the phone has no account yet (account-binding.ts). It tells "none is persisted" from "it could not
// be read now", which only an answer without an error can say; whose session it must be is the
// caller's.

export type UnusableSession = { readonly kind: 'none' | 'unreadable'; readonly detail: string };
type SessionRead = { readonly kind: 'session'; readonly session: Session } | UnusableSession;

const readOnce = async (
  client: ServerClient,
): Promise<SessionRead | { readonly kind: 'refused'; readonly detail: string }> => {
  const { data, error } = await client.auth.getSession();
  if (data.session !== null) return { kind: 'session', session: data.session };
  if (error === null) return { kind: 'none', detail: 'no persisted session' };
  // A refresh the server refused removes the session; one that could not reach it keeps it.
  return isAuthRetryableFetchError(error)
    ? { kind: 'unreadable', detail: error.message }
    : { kind: 'refused', detail: error.message };
};

/**
 * The persisted session now, within one deadline; never rejects. A refresh the auth server refused is
 * read once more: it has removed the session (none) unless its token is still valid.
 */
export const readPersistedSession = async (
  client: ServerClient,
  timers: Timers,
): Promise<SessionRead> => {
  try {
    return await withinDeadline(async () => {
      const first = await readOnce(client);
      if (first.kind !== 'refused') return first;
      const second = await readOnce(client);
      return second.kind === 'refused' ? { kind: 'unreadable', detail: second.detail } : second;
    }, timers);
  } catch (error) {
    return { kind: 'unreadable', detail: errorDetail(error) };
  }
};
