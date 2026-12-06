// Refusal codes of the command layer: the pure appliers and apply_commands return the same
// code, stored in command_log.refusal_reason (snake_case, at most 60 characters).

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
} as const;
export type RefusalReason = (typeof REFUSAL_REASON)[keyof typeof REFUSAL_REASON];

/** command_log.refusal_reason holds at most this many characters (0009). */
export const REFUSAL_REASON_MAX_LENGTH = 60;
