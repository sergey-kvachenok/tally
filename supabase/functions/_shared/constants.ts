// Error reporting of the Edge Functions (Sentry project tally-edge).

/** What a report is about: a handler that threw, or an answer with a 5xx status. */
export const FAILURE_KIND = { Exception: 'exception', Http5xx: 'http_5xx' } as const;

/** The first status counted as a server failure. */
export const SERVER_ERROR_STATUS = 500;

/** The answer to a handler that threw: { error: INTERNAL_ERROR } with SERVER_ERROR_STATUS. */
export const INTERNAL_ERROR = 'internal_error';

/** Error code of a 5xx answer whose body is not { error: string }. */
export const UNKNOWN_ERROR_CODE = 'unknown';

/** Share of requests traced; the Edge runtime has no profiling. */
export const TRACES_SAMPLE_RATE = 0.1;

/** How long a oneshot function waits for Sentry to send before it answers. */
export const FLUSH_TIMEOUT_MS = 2000;
