// Sync tuning: the batch size, the request timeout, the backoff and when a stuck queue head is
// reported.

/** Commands per apply_commands call. */
export const OUTBOX_BATCH_SIZE = 50;
/** Body one request carries: the outbox batch is cut by summed envelope bytes to this. */
export const OUTBOX_BATCH_BODY_BYTES = 262_144;
/**
 * Longest wait for one call to the server: a request of the Supabase client (a batch of 256 KiB
 * on a slow mobile link included) or an awaited supabase-js call (request-timeout.ts); then a
 * request is aborted, an SDK call is no longer waited for, and either fails like the network.
 */
export const REQUEST_TIMEOUT_MS = 30_000;

/**
 * Failed sends of the command at the head of the queue before it is reported as stuck (once): one
 * failure is the network's ordinary weather, several in a row are worth a look. Which failures
 * count: outcome-class.ts.
 */
export const STUCK_HEAD_REPORT_AFTER = 5;

/** The wait after a first failed pass; each failure in a row without progress doubles it. */
export const SYNC_RETRY_BASE_MS = 2_000;
/**
 * The longest wait between two tries. The phone does not listen to the network, so this is about
 * how late it notices, in the foreground, that the network is back.
 */
export const SYNC_RETRY_MAX_MS = 60_000;
