// Names of the Postgres / SQLite state tables written by commands (RowChange.table). The
// list grows with the slice that adds a command writing another table.

export const TABLE_NAME = {
  Workouts: 'workouts',
  WorkoutExercises: 'workout_exercises',
  Sets: 'sets',
  UserSettings: 'user_settings',
  UiEvents: 'ui_events',
  UserExercises: 'user_exercises',
  Notes: 'notes',
  WorkoutDrafts: 'workout_drafts',
} as const;
export type TableName = (typeof TABLE_NAME)[keyof typeof TABLE_NAME];

/** Phone-only tables: written by local commands (SetDraft, ActivateRow), never on the server. */
export const PHONE_ONLY_TABLES: ReadonlySet<TableName> = new Set([TABLE_NAME.WorkoutDrafts]);
