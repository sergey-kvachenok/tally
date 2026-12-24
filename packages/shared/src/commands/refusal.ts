// Refusal codes of the command layer: what the pure appliers refuse with, and what the server's
// write path answers (decisions/offline.md, "Refusal mapping", "Devices"; commands.md,
// "Idempotency"). Which of them the phone acts on: offline.md, "One place classes a server answer".

/**
 * The codes apply_commands answers, by the key its SQL names them with: the server's answer
 * helpers are generated from this registry (supabase/schema/command-answer.ts).
 */
export const SERVER_REFUSAL = {
  InvalidPayload: 'invalid_payload',
  CommandIdReused: 'command_id_reused',
  DeviceNotRegistered: 'device_not_registered',
  ApplyFailed: 'apply_failed',
} as const;

export const REFUSAL_REASON = {
  SettingsNotFound: 'settings_not_found',
  ExerciseNotFound: 'exercise_not_found',
  ExerciseExists: 'exercise_exists',
  CatalogExerciseNotFound: 'catalog_exercise_not_found',
  NothingEdited: 'nothing_edited',
  ExerciseArchived: 'exercise_archived',
  ExerciseNotArchived: 'exercise_not_archived',
  GroupNotFound: 'group_not_found',
  GroupExists: 'group_exists',
  GroupArchived: 'group_archived',
  GroupNotArchived: 'group_not_archived',
  GroupNamedTwice: 'group_named_twice',
  GroupLeftOut: 'group_left_out',
  PlaceIdMissing: 'place_id_missing',
  ...SERVER_REFUSAL,
} as const;
export type RefusalReason = (typeof REFUSAL_REASON)[keyof typeof REFUSAL_REASON];
