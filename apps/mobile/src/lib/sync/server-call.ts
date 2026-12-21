import { isAuthRetryableFetchError } from '@supabase/supabase-js';
import { z } from 'zod';

import { errorDetail } from '../errors/error-detail';
import type { Timers } from '../runtime/system-timers';
import type { ServerClient } from './create-supabase-client';
import { HTTP_STATUS } from './http-status';
import { withinDeadline } from './request-timeout';

// The app's one way to call a client function of the server (decisions/offline.md, "Every server
// call carries the stored user's session"). Before every call it reads the persisted session and
// calls only with the access token of the stored user, set as Authorization by itself, so a
// dropped session can never fall back to the anon key; without that token nothing is sent. The
// call gets the deadline's signal (request-timeout.ts). It answers facts, never decisions: what
// the queue does with them is outcome-class.ts's.

export const CALL_FAILURE = {
  /** No answer: the fetch failed, the deadline ended it, or it was aborted (status 0). */
  Network: 'network',
  /** A success status whose body the client could not read. */
  Malformed: 'malformed',
  /** An error status, with its PostgREST or SQLSTATE code ('' when its body names none). */
  Http: 'http',
  /** No persisted session of the stored user (none, another user's, no token): nothing sent. */
  NoSession: 'no_session',
  /** The persisted session could not be read now: nothing sent. */
  SessionUnreadable: 'session_unreadable',
  /** The server refused the stored user's token, and the session still holds that token. */
  CredentialRejected: 'credential_rejected',
} as const;
type CallFailure = (typeof CALL_FAILURE)[keyof typeof CALL_FAILURE];

export type CallResult =
  | { readonly ok: true; readonly data: unknown }
  | {
      readonly ok: false;
      readonly failure: Exclude<CallFailure, typeof CALL_FAILURE.Http>;
      readonly detail: string;
    }
  | {
      readonly ok: false;
      readonly failure: typeof CALL_FAILURE.Http;
      readonly status: number;
      readonly code: string;
      readonly detail: string;
    };

export type ServerCallDeps = {
  readonly client: ServerClient;
  /** The phone's stored user (sync_meta); the only user a call may carry. */
  readonly userId: string;
  readonly timers: Timers;
};

type SessionToken = { readonly kind: 'token'; readonly token: string };
type UnusableSession = { readonly kind: 'none' | 'unreadable'; readonly detail: string };
type SessionRead = SessionToken | UnusableSession;

/** What a call answers when the stored user has no usable session: before the RPC, or after it. */
const failedRead = (read: UnusableSession): CallResult => ({
  ok: false,
  failure: read.kind === 'none' ? CALL_FAILURE.NoSession : CALL_FAILURE.SessionUnreadable,
  detail: read.detail,
});

/** One read of the persisted session. */
const readOnce = async (
  deps: ServerCallDeps,
): Promise<SessionRead | { readonly kind: 'refused'; readonly detail: string }> => {
  const { data, error } = await deps.client.auth.getSession();
  const session = data.session;
  if (session !== null) {
    if (session.user.id !== deps.userId) return { kind: 'none', detail: 'another user' };
    return session.access_token === ''
      ? { kind: 'none', detail: 'no access token' }
      : { kind: 'token', token: session.access_token };
  }
  if (error === null) return { kind: 'none', detail: 'no persisted session' };
  // A refresh the server refused removes the session; one that could not reach it keeps it.
  return isAuthRetryableFetchError(error)
    ? { kind: 'unreadable', detail: error.message }
    : { kind: 'refused', detail: error.message };
};

/**
 * The stored user's token now, within one deadline. A refresh the auth server refused is read
 * once more: it has removed the session (none) unless the token is still valid.
 */
const readStoredSession = async (deps: ServerCallDeps): Promise<SessionRead> => {
  try {
    return await withinDeadline(async () => {
      const first = await readOnce(deps);
      if (first.kind !== 'refused') return first;
      const second = await readOnce(deps);
      return second.kind === 'refused' ? { kind: 'unreadable', detail: second.detail } : second;
    }, deps.timers);
  } catch (error) {
    return { kind: 'unreadable', detail: errorDetail(error) };
  }
};

/**
 * Codes that say the server did not accept the request's credential, whatever its status:
 * PostgreSQL's own insufficient_privilege, which it raises itself for a role that may not execute
 * a function, and PostgREST's codes for a token it cannot use.
 */
const MISSING_CALLER_CODE = '42501';
const JWT_CODE_PREFIX = 'PGRST30';

const isCredentialRefusal = (status: number, code: string): boolean =>
  status === HTTP_STATUS.Unauthorized ||
  code === MISSING_CALLER_CODE ||
  code.startsWith(JWT_CODE_PREFIX);

/** supabase-js types `error`, but gives the parsed body of an error status as it came. */
type RpcAnswer = { readonly data: unknown; readonly error: unknown; readonly status: number };

/** What is read of an error: a field of another type, or an error of another form, says nothing. */
const errorSchema = z
  .object({ message: z.string().catch(''), code: z.string().catch('') })
  .catch({ message: '', code: '' });

/** The status decides what a call came to; the error only adds its code and its text. */
const resultOf = (answer: RpcAnswer): CallResult => {
  const { data, error, status } = answer;
  const { message, code } = errorSchema.parse(error);
  const detail = message === '' ? `status ${String(status)}` : message;
  if (status === HTTP_STATUS.NoAnswer) return { ok: false, failure: CALL_FAILURE.Network, detail };
  if (status < HTTP_STATUS.SuccessMin || status > HTTP_STATUS.SuccessMax) {
    return { ok: false, failure: CALL_FAILURE.Http, status, code, detail };
  }
  return error === null
    ? { ok: true, data }
    : { ok: false, failure: CALL_FAILURE.Malformed, detail };
};

/** A refused credential, reconciled once against the session: lost, unreadable, the same, or new. */
const reconcile = async (
  deps: ServerCallDeps,
  rejectedToken: string,
  refused: CallResult,
): Promise<CallResult> => {
  const now = await readStoredSession(deps);
  if (now.kind !== 'token') return failedRead(now);
  // A refreshed token is tried by the next call; the same one is never sent again in a loop.
  return now.token === rejectedToken
    ? {
        ok: false,
        failure: CALL_FAILURE.CredentialRejected,
        detail: 'the server refused the token',
      }
    : refused;
};

/**
 * Calls `name` with named `args` as the stored user. It settles: reading the session, the request
 * and the reconciliation of a refused credential each get one deadline.
 */
export const callServer = async (
  deps: ServerCallDeps,
  name: string,
  args: Readonly<Record<string, unknown>>,
): Promise<CallResult> => {
  const session = await readStoredSession(deps);
  if (session.kind !== 'token') return failedRead(session);
  let result: CallResult;
  try {
    // The builder starts a request each time it is awaited: it is awaited exactly once here.
    const answer: RpcAnswer = await withinDeadline(
      (signal) =>
        Promise.resolve(
          deps.client
            .rpc(name, args)
            .setHeader('Authorization', `Bearer ${session.token}`)
            .abortSignal(signal),
        ),
      deps.timers,
    );
    result = resultOf(answer);
  } catch (error) {
    result = { ok: false, failure: CALL_FAILURE.Network, detail: errorDetail(error) };
  }
  if (result.ok || result.failure !== CALL_FAILURE.Http) return result;
  return isCredentialRefusal(result.status, result.code)
    ? reconcile(deps, session.token, result)
    : result;
};
