// Sync tuning: the batch size, the request timeout and the function the outbox is sent to.

/** Commands per apply_commands call. */
export const OUTBOX_BATCH_SIZE = 50;
/**
 * Longest wait for one request of the Supabase client (a batch of 256 KiB on a slow mobile
 * link included); then it is aborted and fails like the network.
 */
export const REQUEST_TIMEOUT_MS = 30_000;

/** Edge Function that applies a batch of commands with the user's JWT. */
export const APPLY_COMMANDS_FUNCTION = 'apply_commands';
