// Sync tuning: the batch size, the request timeout and the function the outbox is sent to.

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
 * The name the transport calls a batch under. No Edge Function has it: the server's
 * apply_commands is a PostgREST RPC, which step 2c switches the transport to.
 */
export const APPLY_COMMANDS_FUNCTION = 'apply_commands';
