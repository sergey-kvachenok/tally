import { REQUEST_TIMEOUT_MS } from './constants';
import type { Timers } from './sync-scheduler';

// Every request of the Supabase client (PostgREST, Edge Functions, auth refresh) settles
// within REQUEST_TIMEOUT_MS: a connection that dies mid-request (no answer, no error) would
// otherwise hang a flush or a discard forever. The request is aborted and rejects like a
// failed fetch, which supabase-js reports as a network failure (Retry, never an empty answer).

/**
 * Named like an abort, so supabase-js passes it on at once (PostgREST's own retry with real
 * sleeps skips aborts); the sync scheduler retries with its backoff instead.
 */
export const REQUEST_TIMEOUT_ERROR = 'AbortError';

const timeoutError = (ms: number): Error =>
  Object.assign(new Error(`no answer within ${String(ms)} ms`), { name: REQUEST_TIMEOUT_ERROR });

/** `fetchImpl` aborted after `ms`; it settles then even if `fetchImpl` ignores the signal. */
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
    return Promise.race([fetchImpl(input, { ...init, signal }), timedOut]).finally(() => {
      timers.clear(handle);
    });
  };
