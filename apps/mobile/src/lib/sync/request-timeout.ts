import { REQUEST_TIMEOUT_MS } from './constants';
import type { Timers } from '../runtime/system-timers';

// Every request of the Supabase client (PostgREST, Edge Functions, auth refresh) settles
// within REQUEST_TIMEOUT_MS, headers AND body: a connection that dies mid-request (no answer,
// or headers and then a body that never ends) would otherwise hang a flush, a discard or
// every getSession forever. The fetch resolves only once the whole body is read, inside the
// timer, and hands supabase-js a response rebuilt from that text (status, status text and
// headers kept; supabase's bodies are JSON or empty). On timeout the request is aborted (the
// socket is released) and rejects like a failed fetch: a network failure (Retry), never an
// empty answer.

/**
 * Named like an abort, so supabase-js passes it on at once (PostgREST's own retry with real
 * sleeps skips aborts); the sync scheduler retries with its backoff instead.
 */
export const REQUEST_TIMEOUT_ERROR = 'AbortError';

/** Statuses that carry no body: the rebuilt response has none either. */
const NO_BODY_STATUSES: ReadonlySet<number> = new Set([204, 205, 304]);

/** The response with its body already read, so the read races the same timer. */
const readWhole = async (response: Response): Promise<Response> => {
  const body = NO_BODY_STATUSES.has(response.status) ? null : await response.text();
  const { status, statusText, headers } = response;
  return new Response(body, { status, statusText, headers });
};

const timeoutError = (ms: number): Error =>
  Object.assign(new Error(`no answer within ${String(ms)} ms`), { name: REQUEST_TIMEOUT_ERROR });

/** `fetchImpl` and its body within `ms`, else aborted; it settles even if the signal is ignored. */
export const withRequestTimeout =
  (fetchImpl: typeof fetch, timers: Timers, ms: number = REQUEST_TIMEOUT_MS): typeof fetch =>
  (input, init) => {
    const controller = new AbortController();
    let handle: unknown = null;
    const timedOut = new Promise<never>((_, reject) => {
      handle = timers.set(() => {
        const error = timeoutError(ms);
        controller.abort(error);
        reject(error);
      }, ms);
    });
    const signal =
      init?.signal == null ? controller.signal : AbortSignal.any([init.signal, controller.signal]);
    const answered = fetchImpl(input, { ...init, signal }).then(readWhole);
    return Promise.race([answered, timedOut]).finally(() => {
      timers.clear(handle);
    });
  };
