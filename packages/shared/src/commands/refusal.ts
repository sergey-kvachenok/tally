// Refusal codes of the command layer: the pure appliers and apply_commands return the same
// code, stored in command_log.refusal_reason (snake_case, at most 60 characters). The last
// group only the server gives: the phone never refuses with them, but reads them back.

export const REFUSAL_REASON = {
  CommandIdReused: 'command_id_reused',
  KindNotImplemented: 'kind_not_implemented',
  InvalidPayload: 'invalid_payload',
  SettingsNotFound: 'settings_not_found',
  // Server-only: the caller's device has no devices row; an unexpected error in one command.
  DeviceNotRegistered: 'device_not_registered',
  ApplyFailed: 'apply_failed',
} as const;
export type RefusalReason = (typeof REFUSAL_REASON)[keyof typeof REFUSAL_REASON];

/** Codes only apply_commands gives (registration, unexpected errors); no pure applier does. */
export const SERVER_ONLY_REFUSAL_REASONS: readonly RefusalReason[] = [
  REFUSAL_REASON.DeviceNotRegistered,
  REFUSAL_REASON.ApplyFailed,
];

/** command_log.refusal_reason holds at most this many characters (0009). */
export const REFUSAL_REASON_MAX_LENGTH = 60;
