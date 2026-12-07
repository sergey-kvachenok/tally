// Limits of the apply_commands Edge Function. MAX_COMMANDS_PER_BATCH equals the SQL
// cmd_max_batch() (0019); supabase/tests/apply-commands-access.test.ts asserts it.

/** Commands per request; the outbox sends larger queues in several batches. */
export const MAX_COMMANDS_PER_BATCH = 500;

/**
 * Request body cap in bytes, checked before parsing (shared MAX_BATCH_BODY_BYTES; supabase/tests
 * asserts the two are equal): the phone cuts its batches by bytes to stay under it.
 */
export const MAX_BODY_BYTES = 1_000_000;

export const HTTP_STATUS = {
  Ok: 200,
  BadRequest: 400,
  Unauthorized: 401,
  Forbidden: 403,
  MethodNotAllowed: 405,
  PayloadTooLarge: 413,
  BadGateway: 502,
} as const;

/** Error codes of the function's error-shaped answers: { error: code, message? }. */
export const FUNCTION_ERROR = {
  MethodNotAllowed: 'method_not_allowed',
  MissingAuthorization: 'missing_authorization',
  Forbidden: 'forbidden',
  BodyTooLarge: 'body_too_large',
  InvalidBody: 'invalid_body',
  TooManyCommands: 'too_many_commands',
  RpcFailed: 'rpc_failed',
  ConfigMissing: 'config_missing',
} as const;

/** SQLSTATE apply_commands raises for a caller that is not signed in or not active. */
export const SQLSTATE_INSUFFICIENT_PRIVILEGE = '42501';

export const BEARER_PREFIX = 'Bearer ';
