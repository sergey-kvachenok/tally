// Sync tuning: batch size, debounce and retry backoff. Named once, used by the sender and
// the scheduler.

/** Commands per apply_commands call. */
export const OUTBOX_BATCH_SIZE = 50;
/** Quiet time after the last dispatch before the outbox is sent. */
export const SYNC_DEBOUNCE_MS = 1_500;
/** First retry after a failed send; doubles per consecutive failure. */
export const RETRY_BASE_MS = 2_000;
/** Ceiling of the retry backoff. */
export const RETRY_MAX_MS = 300_000;

/** Rows per pull request; a shorter page ends the scope. */
export const PULL_PAGE_SIZE = 500;

/** A pull bound older than this behind the phone's clock is reported (a stalled bound). */
export const PULL_BOUND_LAG_WARN_MS = 60_000;

/** Ids per select by primary key (repair, deferred rows); keeps the request URL short. */
export const SELECT_BY_IDS_CHUNK = 100;

/** Edge Function that applies a batch of commands with the user's JWT. */
export const APPLY_COMMANDS_FUNCTION = 'apply_commands';
/** Audit table whose inserts from other devices arrive over Realtime. */
export const COMMAND_LOG_TABLE = 'command_log';
/** One row per installed app; the server refuses StartWorkout from a device without one. */
export const DEVICES_TABLE = 'devices';
/** SQL function (0022): every row stamped before its answer is committed; bounds a pull. */
export const PULL_BOUND_FUNCTION = 'sync_pull_bound';
