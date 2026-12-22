import { type AuthError, isAuthRetryableFetchError } from '@supabase/supabase-js';
import { uuidSchema } from '@tally/shared/model';

import type { LocalDb } from '../db/local-db';
import { readSyncMeta, SYNC_META_KEY } from '../db/sync-meta';
import type { Timers } from '../runtime/system-timers';
import type { ServerClient } from './create-supabase-client';
import { HTTP_STATUS } from './http-status';
import { classifyCall, type StopClass, SYNC_CLASS, SYNC_PHASE } from './outcome-class';
import { readPersistedSession } from './persisted-session';
import { rebindOwner } from './rebind-owner';
import { withinDeadline } from './request-timeout';
import {
  CALL_FAILURE,
  type FailedCall,
  failedRead,
  noAnswer,
  NOT_IN_FOREGROUND,
} from './server-call';

// How the phone gets its account (decisions/account.md, "The account appears with the network"): once,
// from a session the auth client persisted and this module read back, never from the answer of a
// sign-up. With no session persisted it signs up anonymously, at most once per call, and never while
// an earlier sign-up has not settled: the SDK goes on with one after our wait for it ended, and may
// still persist its session. A session that could not be read is never taken for none.

export type BindingDeps = {
  readonly db: LocalDb;
  readonly client: ServerClient;
  readonly timers: Timers;
  /** Whether the app is in the foreground: asked right before a sign-up, never sent without it. */
  readonly isActive: () => boolean;
  /**
   * The phone's user, on every successful call: synchronously after the rewrite of the phone's
   * owner (rebind-owner.ts) when it was made now. It must not mind a repeat: when it throws, the
   * next call is what calls it again.
   */
  readonly onBound: (userId: string) => void;
};

export type BindingResult =
  | {
      readonly ok: true;
      readonly userId: string;
      /** Bound by this call. */ readonly isNew: boolean;
    }
  | { readonly ok: false; readonly cls: StopClass; readonly detail: string };

/** Gives the phone's user, binding the phone to one first when it has none. */
export type EnsureBound = () => Promise<BindingResult>;

/** What a sign-up came to: null when the auth server gave a session, whatever became of it here. */
type SignUpFailure = FailedCall | null;

const signUpFailure = (error: AuthError): FailedCall =>
  isAuthRetryableFetchError(error)
    ? noAnswer(error)
    : {
        ok: false,
        failure: CALL_FAILURE.Http,
        status: error.status ?? HTTP_STATUS.NoAnswer,
        code: error.code ?? '',
        detail: error.message,
      };

const failed = (call: FailedCall): BindingResult => ({
  ok: false,
  cls: classifyCall(SYNC_PHASE.Bind, call, 0),
  detail: call.detail,
});

const unbindable = (detail: string): BindingResult => ({
  ok: false,
  cls: SYNC_CLASS.ForeignSession,
  detail,
});

const bindTo = (deps: BindingDeps, userId: string): BindingResult => {
  const rebound = rebindOwner(deps.db, userId);
  if (!rebound.ok) return { ok: false, cls: SYNC_CLASS.LocalCorrupt, detail: rebound.detail };
  deps.onBound(userId);
  return { ok: true, userId, isNew: true };
};

export const createBinding = (deps: BindingDeps): EnsureBound => {
  const { client, timers } = deps;
  /** The sign-up that has not settled yet, whoever still waits for it. */
  let unsettled: Promise<SignUpFailure> | null = null;

  const signUp = (): Promise<SignUpFailure> => {
    unsettled = client.auth
      .signInAnonymously()
      .then(({ error }) => (error === null ? null : signUpFailure(error)), noAnswer)
      .finally(() => {
        unsettled = null;
      });
    return unsettled;
  };

  return async () => {
    const known = readSyncMeta(deps.db, SYNC_META_KEY.UserId);
    if (known !== null) {
      deps.onBound(known);
      return { ok: true, userId: known, isNew: false };
    }
    // Taken before the read: one that settles during it may have persisted a session the read
    // missed, so it is waited for (at once) and the session read again, not signed up anew.
    const earlier = unsettled;
    let read = await readPersistedSession(client, timers);
    let failure: SignUpFailure = null;
    if (read.kind === 'none') {
      if (earlier === null && !deps.isActive()) return failed(NOT_IN_FOREGROUND);
      const attempt = earlier ?? signUp();
      failure = await withinDeadline(() => attempt, timers).catch(noAnswer);
      read = await readPersistedSession(client, timers);
    }
    if (read.kind !== 'session') {
      if (read.kind === 'unreadable') return failed(failedRead(read));
      const detail = 'signed up, but no session is persisted';
      return failed(failure ?? { ok: false, failure: CALL_FAILURE.Malformed, detail });
    }
    const { user } = read.session;
    if (user.is_anonymous !== true) return unbindable('the session is not anonymous');
    // The rewrite is made once: an id the phone's rows could not hold must not reach it.
    const id = uuidSchema.safeParse(user.id);
    return id.success ? bindTo(deps, id.data) : unbindable('the session names no valid user id');
  };
};
