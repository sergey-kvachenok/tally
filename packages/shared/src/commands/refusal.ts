// Refusal codes of the command layer: the pure appliers and apply_commands return the same
// code, stored in command_log.refusal_reason (snake_case, at most 60 characters). The last
// group only the server gives: the phone never refuses with them, but reads them back.

export const REFUSAL_REASON = {
  CommandIdReused: 'command_id_reused',
  VoiceForbidden: 'voice_forbidden',
  KindNotImplemented: 'kind_not_implemented',
  InvalidPayload: 'invalid_payload',
  WorkoutNotFound: 'workout_not_found',
  WorkoutExists: 'workout_exists',
  WorkoutFinished: 'workout_finished',
  WorkoutNotFinished: 'workout_not_finished',
  ActiveWorkoutExists: 'active_workout_exists',
  WorkoutHasDoneSets: 'workout_has_done_sets',
  FinishBeforeStart: 'finish_before_start',
  WorkoutExerciseNotFound: 'workout_exercise_not_found',
  SetNotFound: 'set_not_found',
  SetExists: 'set_exists',
  SetNoTaken: 'set_no_taken',
  SetExerciseMismatch: 'set_exercise_mismatch',
  SetAlreadyDone: 'set_already_done',
  SetNotDone: 'set_not_done',
  SetStartAfterDone: 'set_start_after_done',
  SettingsNotFound: 'settings_not_found',
  SetStatusMismatch: 'set_status_mismatch',
  WorkoutExerciseExists: 'workout_exercise_exists',
  WorkoutExerciseMismatch: 'workout_exercise_mismatch',
  WorkoutExerciseDone: 'workout_exercise_done',
  WorkoutExerciseNotSkipped: 'workout_exercise_not_skipped',
  WorkoutExerciseHasDoneSets: 'workout_exercise_has_done_sets',
  PositionOutOfRange: 'position_out_of_range',
  OrderMismatch: 'order_mismatch',
  SupersetGroupNotFound: 'superset_group_not_found',
  ExerciseNotFound: 'exercise_not_found',
  ExerciseCatalogChanged: 'exercise_catalog_changed',
  ExerciseCatalogTaken: 'exercise_catalog_taken',
  NoteNotFound: 'note_not_found',
  NoteExists: 'note_exists',
  NoteSlotTaken: 'note_slot_taken',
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
