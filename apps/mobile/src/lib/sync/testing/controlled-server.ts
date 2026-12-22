import type { SupportedStorage } from '@supabase/supabase-js';
import { TEST_NOW } from '@tally/shared/testing';

import type { Timers } from '../../runtime/system-timers';
import { createServerClient, type ServerClient } from '../create-supabase-client';

// Test doubles at the network boundary of the real supabase-js client: a fetch whose answers the
// test controls and records, and an in-memory session storage. Everything between them, the SDK's
// own processing included, is the production code.

export const TEST_SERVER_URL = 'http://localhost:54321';
export const TEST_ANON_KEY = 'test-anon-key';

const urlOf = (input: string | URL | Request): string =>
  input instanceof Request ? input.url : String(input);

/** The path prefix of a Data API RPC, as PostgREST serves it. */
const DATA_API_RPC_PATH = '/rest/v1/rpc/';

/** The name a Data API RPC request calls: all of the path after the prefix; null for another path. */
export const rpcNameOf = (input: string | URL | Request): string | null => {
  const { pathname } = new URL(urlOf(input));
  return pathname.startsWith(DATA_API_RPC_PATH) ? pathname.slice(DATA_API_RPC_PATH.length) : null;
};

/** The path prefix of the Data API's tables; its functions are under it too. */
const DATA_API_PATH = '/rest/v1/';

/** The table a Data API request reads rows of; null for a function or another path. */
export const tableOf = (input: string | URL | Request): string | null => {
  const { pathname } = new URL(urlOf(input));
  const isTable = pathname.startsWith(DATA_API_PATH) && !pathname.startsWith(DATA_API_RPC_PATH);
  return isTable ? pathname.slice(DATA_API_PATH.length) : null;
};

/** The path of the auth server an anonymous sign-up is a POST to. */
const SIGN_UP_PATH = '/auth/v1/signup';

export const isSignUp = (input: string | URL | Request): boolean =>
  new URL(urlOf(input)).pathname === SIGN_UP_PATH;

/** The suffix of the key the SDK keeps its session under. */
const SESSION_KEY_SUFFIX = '-auth-token';
/** 2100-01-01 in seconds: a session that never needs a refresh in a test. */
const FAR_FUTURE_EXPIRY_S = 4_102_444_800;
const SESSION_LIFETIME_S = 3_600;

/** 2000-01-01 in seconds: a session the SDK refreshes before it answers with it. */
const PAST_EXPIRY_S = 946_684_800;

/** A persisted anonymous session of `userId`; its token defaults to the user id. */
export const persistedSession = (userId: string, token: string = userId) => ({
  access_token: token,
  refresh_token: `refresh-${userId}`,
  token_type: 'bearer',
  expires_in: SESSION_LIFETIME_S,
  expires_at: FAR_FUTURE_EXPIRY_S,
  user: {
    id: userId,
    aud: 'authenticated',
    role: 'authenticated',
    is_anonymous: true,
    app_metadata: {},
    user_metadata: {},
    created_at: TEST_NOW,
  },
});

/** The same session, its access token expired. */
export const expiredSession = (userId: string) => ({
  ...persistedSession(userId),
  expires_at: PAST_EXPIRY_S,
});

export type MemoryStorage = SupportedStorage & {
  /** Sets (or with null clears) the session the SDK reads. */
  readonly setSession: (session: object | null) => void;
  /** The session as the SDK left it, null when it removed it. */
  readonly session: () => unknown;
  /**
   * Holds the n-th read of the session from now until the returned release is called; a stale one
   * then answers with the session as it was when the read began.
   */
  readonly holdRead: (n: number, options?: { readonly stale: boolean }) => () => void;
  /** Holds the next write of the session: nothing is stored until the returned release is called. */
  readonly holdWrite: () => () => void;
  /** Reads of the session held so far. */
  readonly heldReads: () => number;
};

export const memoryStorage = (): MemoryStorage => {
  const items = new Map<string, string>();
  let session: string | null = null;
  let holdAt = 0;
  let held = 0;
  let isStale = false;
  let release: () => void = () => undefined;
  let writeHeld: Promise<void> | null = null;
  const isSessionKey = (key: string) => key.endsWith(SESSION_KEY_SUFFIX);
  return {
    getItem: async (key) => {
      if (!isSessionKey(key)) return items.get(key) ?? null;
      const earlier = session;
      holdAt -= 1;
      if (holdAt === 0) {
        held += 1;
        await new Promise<void>((resolve) => {
          release = resolve;
        });
        if (isStale) return earlier;
      }
      return session;
    },
    setItem: async (key, value) => {
      if (!isSessionKey(key)) {
        items.set(key, value);
        return;
      }
      if (writeHeld !== null) await writeHeld;
      session = value;
    },
    removeItem: async (key) => {
      if (isSessionKey(key)) session = null;
      else items.delete(key);
      return Promise.resolve();
    },
    setSession: (value) => {
      session = value === null ? null : JSON.stringify(value);
    },
    session: () => (session === null ? null : (JSON.parse(session) as unknown)),
    holdRead: (n, options) => {
      holdAt = n;
      isStale = options?.stale ?? false;
      return () => {
        release();
      };
    },
    holdWrite: () => {
      let done: () => void = () => undefined;
      writeHeld = new Promise((resolve) => {
        done = resolve;
      });
      return () => {
        writeHeld = null;
        done();
      };
    },
    heldReads: () => held,
  };
};

export type RecordedRequest = {
  /** The RPC's name, null for any other request (an auth refresh or a sign-up). */
  readonly rpc: string | null;
  readonly isSignUp: boolean;
  /** Of a read of rows only: its table and its query. */
  readonly read?: { readonly table: string; readonly query: string };
  readonly authorization: string | null;
  /** The JSON body: of an RPC, its named arguments. */
  readonly args: unknown;
};

export type Answer = (request: RecordedRequest) => Response | Promise<Response>;

/** A fetch that answers as `answer` says and records every request it was given. */
export const controlledFetch = (answer: Answer) => {
  const requests: RecordedRequest[] = [];
  const fetchImpl: typeof fetch = async (input, init) => {
    const text = typeof init?.body === 'string' ? init.body : null;
    const table = tableOf(input);
    const request: RecordedRequest = {
      rpc: rpcNameOf(input),
      isSignUp: isSignUp(input),
      ...(table === null
        ? {}
        : { read: { table, query: decodeURIComponent(new URL(urlOf(input)).search) } }),
      authorization: new Headers(init?.headers).get('Authorization'),
      args: text === null ? null : (JSON.parse(text) as unknown),
    };
    requests.push(request);
    return answer(request);
  };
  return {
    fetch: fetchImpl,
    requests,
    rpcRequests: () => requests.filter((request) => request.rpc !== null),
    reads: () => requests.flatMap(({ read }) => (read === undefined ? [] : [read])),
    signUps: () => requests.filter((request) => request.isSignUp),
  };
};

export const jsonResponse = (status: number, body: unknown): Response =>
  new Response(typeof body === 'string' ? body : JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });

/** The rows of a read with how many there are in all, as PostgREST gives them for an exact count. */
export const rowsResponse = (rows: readonly unknown[], count: number = rows.length): Response =>
  new Response(JSON.stringify(rows), {
    status: 200,
    headers: {
      'content-type': 'application/json',
      'content-range': `${rows.length === 0 ? '*' : `0-${String(rows.length - 1)}`}/${String(count)}`,
    },
  });

/** A PostgREST error body with its code. */
export const errorResponse = (status: number, code: string): Response =>
  jsonResponse(status, { code, message: `error ${code}`, details: null, hint: null });

export const testServerClient = (
  storage: SupportedStorage,
  fetchImpl: typeof fetch,
  timers: Timers,
): ServerClient =>
  createServerClient({
    url: TEST_SERVER_URL,
    anonKey: TEST_ANON_KEY,
    storage,
    fetch: fetchImpl,
    timers,
  });
