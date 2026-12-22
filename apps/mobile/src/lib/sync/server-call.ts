import { z } from 'zod';

import { errorDetail } from '../errors/error-detail';
import type { Timers } from '../runtime/system-timers';
import type { ServerClient } from './create-supabase-client';
import { HTTP_STATUS } from './http-status';
import { readPersistedSession, type UnusableSession } from './persisted-session';
import { withinDeadline } from './request-timeout';

// The app's one way to the server: a call of a client function, and a read of rows by their keys or
// above a value (decisions/offline.md, "Every server call carries the stored user's session"). Before
// every call it reads the persisted session and calls only with the access token of the stored user, set as Authorization by itself, so a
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
  /** The app left the foreground before the request: nothing sent. */
  Inactive: 'inactive',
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

export type FailedCall = Extract<CallResult, { ok: false }>;

/** A call that ended without an answer. */
export const noAnswer = (error: unknown): FailedCall => ({
  ok: false,
  failure: CALL_FAILURE.Network,
  detail: errorDetail(error),
});

/** A call not made: the app is in the background. */
export const NOT_IN_FOREGROUND: FailedCall = {
  ok: false,
  failure: CALL_FAILURE.Inactive,
  detail: 'the app is in the background',
};

export type ServerCallDeps = {
  readonly client: ServerClient;
  /** The phone's stored user (sync_meta); the only user a call may carry. */
  readonly userId: string;
  readonly timers: Timers;
  /** Whether the app is in the foreground: asked right before a request, never sent without it. */
  readonly isActive: () => boolean;
};

type SessionToken = { readonly kind: 'token'; readonly token: string };

/** What a call comes to without a usable session: before the request, or after it. */
export const failedRead = (read: UnusableSession): FailedCall => ({
  ok: false,
  failure: read.kind === 'none' ? CALL_FAILURE.NoSession : CALL_FAILURE.SessionUnreadable,
  detail: read.detail,
});

/** The stored user's token now; another user's session, or one without a token, counts as none. */
const readStoredSession = async (deps: ServerCallDeps): Promise<SessionToken | UnusableSession> => {
  const read = await readPersistedSession(deps.client, deps.timers);
  if (read.kind !== 'session') return read;
  const { user, access_token: token } = read.session;
  if (user.id !== deps.userId) return { kind: 'none', detail: 'another user' };
  return token === '' ? { kind: 'none', detail: 'no access token' } : { kind: 'token', token };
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
type Answer = { readonly data: unknown; readonly error: unknown; readonly status: number };
/** A request supabase-js has not started: awaiting it starts it. */
type Request<A extends Answer> = {
  readonly setHeader: (
    name: string,
    value: string,
  ) => { readonly abortSignal: (signal: AbortSignal) => PromiseLike<A> };
};

/** What is read of an error: a field of another type, or an error of another form, says nothing. */
const errorSchema = z
  .object({ message: z.string().catch(''), code: z.string().catch('') })
  .catch({ message: '', code: '' });

/** The status decides what a call came to; the error only adds its code and its text. */
const resultOf = (answer: Answer, data: unknown): CallResult => {
  const { error, status } = answer;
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
 * Sends the request `build` makes as the stored user; `dataOf` is what an answer gives. The app must
 * be in the foreground once the session is read; supabase-js still reads its own session after that
 * check, which is not made again. It settles: reading the session, the request and the
 * reconciliation of a refused credential each get one deadline.
 */
const send = async <A extends Answer>(
  deps: ServerCallDeps,
  build: (client: ServerClient) => Request<A>,
  dataOf: (answer: A) => unknown,
): Promise<CallResult> => {
  const session = await readStoredSession(deps);
  if (session.kind !== 'token') return failedRead(session);
  if (!deps.isActive()) return NOT_IN_FOREGROUND;
  let result: CallResult;
  try {
    // The builder starts a request each time it is awaited: it is awaited exactly once here.
    const answer = await withinDeadline(
      (signal) =>
        Promise.resolve(
          build(deps.client)
            .setHeader('Authorization', `Bearer ${session.token}`)
            .abortSignal(signal),
        ),
      deps.timers,
    );
    result = resultOf(answer, dataOf(answer));
  } catch (error) {
    result = noAnswer(error);
  }
  if (result.ok || result.failure !== CALL_FAILURE.Http) return result;
  return isCredentialRefusal(result.status, result.code)
    ? reconcile(deps, session.token, result)
    : result;
};

/** Calls the function `name` with named `args` as the stored user. */
export const callServer = (
  deps: ServerCallDeps,
  name: string,
  args: Readonly<Record<string, unknown>>,
): Promise<CallResult> =>
  send(
    deps,
    (client) => client.rpc(name, args),
    ({ data }) => data,
  );

/** What a read gives: the rows as they came, and how many the server counted for it. */
export type RowsAnswer = { readonly rows: unknown; readonly count: number | null };
const rowsAnswerOf = ({ data, count }: Answer & { readonly count: number | null }): RowsAnswer => ({
  rows: data,
  count,
});

/**
 * Reads the rows of `table` whose `key` is one of `ids` as the stored user. The SDK's own retries,
 * which sleep between the tries, are off: a failed read is told to the user, who tries again.
 */
export const readRows = (
  deps: ServerCallDeps,
  table: string,
  key: string,
  ids: readonly string[],
): Promise<CallResult> =>
  send(
    deps,
    (client) => client.from(table).select('*', { count: 'exact' }).in(key, ids).retry(false),
    rowsAnswerOf,
  );

/**
 * Reads the rows of `table` whose `column` is above `value` as the stored user: `columns` in
 * PostgREST's form, which can take along the rows that refer to each. No retry of the SDK's own:
 * the caller reads again later.
 */
export const readRowsAbove = (
  deps: ServerCallDeps,
  table: string,
  columns: string,
  column: string,
  value: number,
): Promise<CallResult> =>
  send(
    deps,
    (client) =>
      client.from(table).select(columns, { count: 'exact' }).gt(column, value).retry(false),
    rowsAnswerOf,
  );
