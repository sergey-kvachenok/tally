import { REQUEST_TIMEOUT_MS } from './constants';
import type { Timers } from '../runtime/system-timers';

// Every call to the server settles within REQUEST_TIMEOUT_MS (withinDeadline): each request
// of the Supabase client, headers AND body (withRequestTimeout), and each awaited call the app
// makes through supabase-js (an auth call, an RPC), which can also stall outside fetch. A connection that dies mid-request (no answer, or headers and then a body
// that never ends) would otherwise hang a flush or the start forever. The fetch resolves only
// once the whole body is read, inside the timer, and hands supabase-js a response rebuilt
// from that text (status, status text and headers kept; supabase's bodies are JSON or empty).
// On timeout a request is aborted (the fetch gets the deadline's signal, so its socket is
// released); an awaited SDK call ignores the signal, so only the wait for it ends and a late
// answer is dropped. Either way the call rejects like a failed fetch: a network failure (Retry),
// never an empty answer. An RPC gets its deadline's signal too (server-call.ts), and a request
// whose signal is already aborted never reaches fetch: supabase-js may still be reading its own
// session when the deadline ends, and only then build the request. Nothing more guards a request
// that still leaves late: it carries the same command ids, and the server's log answers a
// repeated id as a duplicate (decisions/commands.md, "Idempotency").

/**
 * Named like an abort, so supabase-js passes it on at once (PostgREST's own retry with real
 * sleeps skips aborts); the caller reads it as a network failure.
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

/** The error a request aborted before it started fails with: its signal's, else a timeout. */
const abortReasonOf = (signal: AbortSignal, ms: number): Error =>
  signal.reason instanceof Error ? signal.reason : timeoutError(ms);

/**
 * `run` within `ms`, else rejected with the timeout error and its signal aborted; it settles
 * even if `run` ignores the signal and never does.
 */
export const withinDeadline = <T>(
  run: (signal: AbortSignal) => Promise<T>,
  timers: Timers,
  ms: number = REQUEST_TIMEOUT_MS,
): Promise<T> => {
  const controller = new AbortController();
  let handle: unknown = null;
  const timedOut = new Promise<never>((_, reject) => {
    handle = timers.set(() => {
      const error = timeoutError(ms);
      controller.abort(error);
      reject(error);
    }, ms);
  });
  const answered = Promise.resolve().then(() => run(controller.signal));
  return Promise.race([answered, timedOut]).finally(() => {
    timers.clear(handle);
  });
};

/** `fetchImpl` and its body within `ms`, else aborted (withinDeadline). */
export const withRequestTimeout =
  (fetchImpl: typeof fetch, timers: Timers, ms: number = REQUEST_TIMEOUT_MS): typeof fetch =>
  (input, init) =>
    withinDeadline(
      (own) => {
        if (init?.signal?.aborted === true) return Promise.reject(abortReasonOf(init.signal, ms));
        const signal = init?.signal == null ? own : AbortSignal.any([init.signal, own]);
        return fetchImpl(input, { ...init, signal }).then(readWhole);
      },
      timers,
      ms,
    );
