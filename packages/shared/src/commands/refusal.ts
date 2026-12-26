// What the pure appliers refuse a command with.

export const REFUSAL_REASON = {
  SettingsNotFound: 'settings_not_found',
  ExerciseNotFound: 'exercise_not_found',
  ExerciseExists: 'exercise_exists',
  CatalogExerciseNotFound: 'catalog_exercise_not_found',
  NothingEdited: 'nothing_edited',
  /** The edits are no longer what the command to undo left. */
  EditsChanged: 'edits_changed',
  ExerciseArchived: 'exercise_archived',
  ExerciseNotArchived: 'exercise_not_archived',
  /** An own exercise of a finished workout is archived, never deleted. */
  ExerciseHasHistory: 'exercise_has_history',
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
  /** Without a done set a workout does not go to the history. */
  WorkoutNothingDone: 'workout_nothing_done',
  WorkoutCardExists: 'workout_card_exists',
  WorkoutCardNotFound: 'workout_card_not_found',
  WorkoutSetNotFound: 'workout_set_not_found',
  WorkoutSetExists: 'workout_set_exists',
  /** The set is done; or, of a workout to cancel, one of its sets. */
  WorkoutSetDone: 'workout_set_done',
  /** A number of the set the exercise records is empty. */
  WorkoutSetIncomplete: 'workout_set_incomplete',
  /** The card has as many sets as it may. */
  WorkoutSetsFull: 'workout_sets_full',
  /** The only set of a card stays. */
  WorkoutSetOnly: 'workout_set_only',
  /** The exercise records no such number, or not in these bounds; the same of a weight step. */
  ValueNotRecorded: 'value_not_recorded',
  /** An exercise with a time does not enter a workout yet (workout/entry.ts). */
  ExerciseTimed: 'exercise_timed',
  /** Sets the exercise does not record, or the group of an exercise that has none. */
  InvalidPayload: 'invalid_payload',
  /** A second running workout. */
  ActiveWorkoutExists: 'active_workout_exists',
} as const;
export type RefusalReason = (typeof REFUSAL_REASON)[keyof typeof REFUSAL_REASON];
