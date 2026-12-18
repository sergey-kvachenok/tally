import { isAuthRetryableFetchError } from '@supabase/supabase-js';

import type { Timers } from '../runtime/system-timers';
import type { ServerClient } from './create-supabase-client';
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
  /** An error status, with its PostgREST or SQLSTATE code. */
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

type SessionRead =
  | { readonly kind: 'token'; readonly token: string }
  | { readonly kind: 'none'; readonly detail: string }
  | { readonly kind: 'unreadable'; readonly detail: string };

const messageOf = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

/** One read of the persisted session, within the deadline. */
const readOnce = async (
  deps: ServerCallDeps,
): Promise<SessionRead | { readonly kind: 'refused'; readonly detail: string }> => {
  try {
    const { data, error } = await withinDeadline(() => deps.client.auth.getSession(), deps.timers);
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
  } catch (error) {
    return { kind: 'unreadable', detail: messageOf(error) };
  }
};

/**
 * The stored user's token now. A refresh the auth server refused is read once more: it has
 * removed the session (none) unless the token is still valid.
 */
export const readStoredSession = async (deps: ServerCallDeps): Promise<SessionRead> => {
  const first = await readOnce(deps);
  if (first.kind !== 'refused') return first;
  const second = await readOnce(deps);
  return second.kind === 'refused' ? { kind: 'unreadable', detail: second.detail } : second;
};

/** HTTP statuses and codes that say the server did not accept the request's credential. */
const UNAUTHORIZED_STATUS = 401;
const MISSING_CALLER_CODE = '42501';
const JWT_CODE_PREFIX = 'PGRST30';

const isCredentialRefusal = (status: number, code: string): boolean =>
  status === UNAUTHORIZED_STATUS ||
  code === MISSING_CALLER_CODE ||
  code.startsWith(JWT_CODE_PREFIX);

const SUCCESS_MIN = 200;
const SUCCESS_MAX = 299;
const NO_ANSWER_STATUS = 0;

type RpcAnswer = {
  readonly data: unknown;
  readonly error: { readonly message: string; readonly code?: string } | null;
  readonly status: number;
};

const resultOf = (answer: RpcAnswer): CallResult => {
  const { error, status } = answer;
  if (error === null) return { ok: true, data: answer.data };
  if (status === NO_ANSWER_STATUS) {
    return { ok: false, failure: CALL_FAILURE.Network, detail: error.message };
  }
  if (status >= SUCCESS_MIN && status <= SUCCESS_MAX) {
    return { ok: false, failure: CALL_FAILURE.Malformed, detail: error.message };
  }
  const code = error.code ?? '';
  return { ok: false, failure: CALL_FAILURE.Http, status, code, detail: error.message };
};

/** A refused credential, reconciled once against the session: lost, unreadable, the same, or new. */
const reconcile = async (
  deps: ServerCallDeps,
  rejectedToken: string,
  refused: CallResult,
): Promise<CallResult> => {
  const now = await readStoredSession(deps);
  if (now.kind === 'none')
    return { ok: false, failure: CALL_FAILURE.NoSession, detail: now.detail };
  if (now.kind === 'unreadable') {
    return { ok: false, failure: CALL_FAILURE.SessionUnreadable, detail: now.detail };
  }
  // A refreshed token is tried by the next call; the same one is never sent again in a loop.
  return now.token === rejectedToken
    ? {
        ok: false,
        failure: CALL_FAILURE.CredentialRejected,
        detail: 'the server refused the token',
      }
    : refused;
};

/** Calls `name` with named `args` as the stored user; settles within the deadlines. */
export const callServer = async (
  deps: ServerCallDeps,
  name: string,
  args: Readonly<Record<string, unknown>>,
): Promise<CallResult> => {
  const session = await readStoredSession(deps);
  if (session.kind === 'none') {
    return { ok: false, failure: CALL_FAILURE.NoSession, detail: session.detail };
  }
  if (session.kind === 'unreadable') {
    return { ok: false, failure: CALL_FAILURE.SessionUnreadable, detail: session.detail };
  }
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
    result = { ok: false, failure: CALL_FAILURE.Network, detail: messageOf(error) };
  }
  if (result.ok || result.failure !== CALL_FAILURE.Http) return result;
  return isCredentialRefusal(result.status, result.code)
    ? reconcile(deps, session.token, result)
    : result;
};
