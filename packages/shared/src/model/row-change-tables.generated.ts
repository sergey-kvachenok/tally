// Generated from the SQL allowlist (cmd_row_change_tables), the primary keys, the foreign keys to
// auth.users, the unique constraints and partial indexes and the cascades of the replayed migrations.
// Never edit by hand.

export const TABLE_NAME = {
  ArchivedExercises: 'archived_exercises',
  ArchivedGroups: 'archived_groups',
  ExerciseEditSets: 'exercise_edit_sets',
  ExerciseEdits: 'exercise_edits',
  ExerciseSets: 'exercise_sets',
  Exercises: 'exercises',
  GroupPlaces: 'group_places',
  OwnGroups: 'own_groups',
  UserSettings: 'user_settings',
  WorkoutExercises: 'workout_exercises',
  WorkoutSets: 'workout_sets',
  Workouts: 'workouts',
} as const;

export const TABLE_KEY = {
  archived_exercises: 'id',
  archived_groups: 'id',
  exercise_edit_sets: 'id',
  exercise_edits: 'id',
  exercise_sets: 'id',
  exercises: 'id',
  group_places: 'id',
  own_groups: 'id',
  user_settings: 'userId',
  workout_exercises: 'id',
  workout_sets: 'id',
  workouts: 'id',
} as const;

export const TABLE_OWNER = {
  archived_exercises: 'userId',
  archived_groups: 'userId',
  exercise_edit_sets: 'userId',
  exercise_edits: 'userId',
  exercise_sets: 'userId',
  exercises: 'userId',
  group_places: 'userId',
  own_groups: 'userId',
  user_settings: 'userId',
  workout_exercises: 'userId',
  workout_sets: 'userId',
  workouts: 'userId',
} as const;

export const TABLE_OPS = {
  archived_exercises: ['upsert', 'delete'],
  archived_groups: ['upsert', 'delete'],
  exercise_edit_sets: ['upsert', 'delete'],
  exercise_edits: ['upsert'],
  exercise_sets: ['upsert', 'delete'],
  exercises: ['upsert', 'delete'],
  group_places: ['upsert'],
  own_groups: ['upsert'],
  user_settings: ['update'],
  workout_exercises: ['upsert', 'delete'],
  workout_sets: ['upsert', 'delete'],
  workouts: ['upsert'],
} as const;

export const TABLE_UNIQUE = {
  archived_exercises: [['userId', 'exerciseSlug']],
  archived_groups: [
    ['userId', 'muscleGroup'],
    ['userId', 'ownGroupId'],
  ],
  exercise_edit_sets: [],
  exercise_edits: [['userId', 'exerciseSlug']],
  exercise_sets: [],
  exercises: [],
  group_places: [
    ['userId', 'muscleGroup'],
    ['userId', 'ownGroupId'],
  ],
  own_groups: [],
  user_settings: [],
  workout_exercises: [],
  workout_sets: [],
  workouts: [],
} as const;

export const TABLE_UNIQUE_WHILE_NULL = {
  archived_exercises: [],
  archived_groups: [],
  exercise_edit_sets: [],
  exercise_edits: [],
  exercise_sets: [],
  exercises: [],
  group_places: [],
  own_groups: [],
  user_settings: [],
  workout_exercises: [],
  workout_sets: [],
  workouts: [{ index: 'workouts_active_idx', fields: ['userId'], whileNull: 'finishedAt' }],
} as const;

export const TABLE_CASCADE = {
  archived_exercises: {},
  archived_groups: {},
  exercise_edit_sets: { editsId: 'exercise_edits' },
  exercise_edits: {},
  exercise_sets: { exerciseId: 'exercises' },
  exercises: {},
  group_places: {},
  own_groups: {},
  user_settings: {},
  workout_exercises: { workoutId: 'workouts' },
  workout_sets: { workoutExerciseId: 'workout_exercises' },
  workouts: {},
} as const;
