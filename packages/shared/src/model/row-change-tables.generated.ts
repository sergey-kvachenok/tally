// Generated from the SQL allowlist (cmd_row_change_tables), the primary keys, the foreign keys to
// auth.users and the unique constraints of the replayed migrations. Never edit by hand.

export const TABLE_NAME = {
  ExerciseEditSets: 'exercise_edit_sets',
  ExerciseEdits: 'exercise_edits',
  ExerciseSets: 'exercise_sets',
  Exercises: 'exercises',
  UserSettings: 'user_settings',
} as const;

export const TABLE_KEY = {
  exercise_edit_sets: 'id',
  exercise_edits: 'id',
  exercise_sets: 'id',
  exercises: 'id',
  user_settings: 'userId',
} as const;

export const TABLE_OWNER = {
  exercise_edit_sets: 'userId',
  exercise_edits: 'userId',
  exercise_sets: 'userId',
  exercises: 'userId',
  user_settings: 'userId',
} as const;

export const TABLE_OPS = {
  exercise_edit_sets: ['upsert', 'delete'],
  exercise_edits: ['upsert'],
  exercise_sets: ['upsert', 'delete'],
  exercises: ['upsert'],
  user_settings: ['update'],
} as const;

export const TABLE_UNIQUE = {
  exercise_edit_sets: [],
  exercise_edits: [['userId', 'exerciseSlug']],
  exercise_sets: [],
  exercises: [],
  user_settings: [],
} as const;
