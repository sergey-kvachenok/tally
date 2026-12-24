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
  /** A second running workout: the server's workouts_active_idx, and the phone's own appliers. */
  ActiveWorkoutExists: 'active_workout_exists',
} as const;

/** The refusals the server's log keeps, so that a command sent again is answered with them again. */
export const LOGGED_REFUSALS: readonly string[] = [
  SERVER_REFUSAL.InvalidPayload,
  SERVER_REFUSAL.ActiveWorkoutExists,
];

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
  WorkoutNotFound: 'workout_not_found',
  WorkoutFinished: 'workout_finished',
  WorkoutExists: 'workout_exists',
  WorkoutCardExists: 'workout_card_exists',
  WorkoutSetNotFound: 'workout_set_not_found',
  WorkoutSetDone: 'workout_set_done',
  /** A number of the set the exercise records is empty. */
  WorkoutSetIncomplete: 'workout_set_incomplete',
  /** The exercise records no such number, or not in these bounds. */
  ValueNotRecorded: 'value_not_recorded',
  /** An exercise with a time does not enter a workout yet (workout/entry.ts). */
  ExerciseTimed: 'exercise_timed',
  ...SERVER_REFUSAL,
} as const;
export type RefusalReason = (typeof REFUSAL_REASON)[keyof typeof REFUSAL_REASON];
