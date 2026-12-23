// Generated from the SQL allowlist (cmd_row_change_tables), the primary keys and the foreign keys
// to auth.users of the replayed migrations. Never edit by hand.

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
