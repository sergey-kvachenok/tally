// Generated from the SQL allowlist (cmd_row_change_tables), the primary keys, the foreign keys to
// auth.users, the unique constraints and the cascades of the replayed migrations. Never edit by hand.

export const TABLE_NAME = {
  ArchivedExercises: 'archived_exercises',
  ExerciseEditSets: 'exercise_edit_sets',
  ExerciseEdits: 'exercise_edits',
  ExerciseSets: 'exercise_sets',
  Exercises: 'exercises',
  UserSettings: 'user_settings',
} as const;

export const TABLE_KEY = {
  archived_exercises: 'id',
  exercise_edit_sets: 'id',
  exercise_edits: 'id',
  exercise_sets: 'id',
  exercises: 'id',
  user_settings: 'userId',
} as const;

export const TABLE_OWNER = {
  archived_exercises: 'userId',
  exercise_edit_sets: 'userId',
  exercise_edits: 'userId',
  exercise_sets: 'userId',
  exercises: 'userId',
  user_settings: 'userId',
} as const;

export const TABLE_OPS = {
  archived_exercises: ['upsert', 'delete'],
  exercise_edit_sets: ['upsert', 'delete'],
  exercise_edits: ['upsert'],
  exercise_sets: ['upsert', 'delete'],
  exercises: ['upsert', 'delete'],
  user_settings: ['update'],
} as const;

export const TABLE_UNIQUE = {
  archived_exercises: [['userId', 'exerciseSlug']],
  exercise_edit_sets: [],
  exercise_edits: [['userId', 'exerciseSlug']],
  exercise_sets: [],
  exercises: [],
  user_settings: [],
} as const;

export const TABLE_CASCADE = {
  archived_exercises: {},
  exercise_edit_sets: { editsId: 'exercise_edits' },
  exercise_edits: {},
  exercise_sets: { exerciseId: 'exercises' },
  exercises: {},
  user_settings: {},
} as const;
