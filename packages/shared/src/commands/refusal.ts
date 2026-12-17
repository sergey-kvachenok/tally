// Refusal codes of the command layer: what the pure appliers refuse with, and the one code the
// phone reads back from a send (an unexpected server error in one command: sent again).

export const REFUSAL_REASON = {
  SettingsNotFound: 'settings_not_found',
  ApplyFailed: 'apply_failed',
} as const;
export type RefusalReason = (typeof REFUSAL_REASON)[keyof typeof REFUSAL_REASON];
