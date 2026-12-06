import {
  noteSchema,
  setSchema,
  TABLE_NAME,
  type TableName,
  uiEventSchema,
  userExerciseSchema,
  userSettingsSchema,
  workoutDraftSchema,
  workoutExerciseSchema,
  workoutSchema,
} from '@tally/shared/model';
import type { z } from 'zod';

// Per command-written table: its row schema (column types, server-row validation) and its
// primary key. The phone mirrors every one of them except the server-only logs, and keeps
// phone-only tables (the active-row draft) that the server never has.

export const ROW_SCHEMAS: Readonly<Record<TableName, z.ZodObject>> = {
  [TABLE_NAME.Workouts]: workoutSchema,
  [TABLE_NAME.WorkoutExercises]: workoutExerciseSchema,
  [TABLE_NAME.Sets]: setSchema,
  [TABLE_NAME.UserSettings]: userSettingsSchema,
  [TABLE_NAME.UiEvents]: uiEventSchema,
  [TABLE_NAME.UserExercises]: userExerciseSchema,
  [TABLE_NAME.Notes]: noteSchema,
  [TABLE_NAME.WorkoutDrafts]: workoutDraftSchema,
};

/** Primary key column (snake_case) per table; RowChange.id holds its value. */
export const primaryKeyOf = (table: TableName): string =>
  table === TABLE_NAME.UserSettings ? 'user_id' : 'id';

/** Command tables that live only on the server (append-only logs); the phone skips them. */
export const SERVER_ONLY_TABLES: ReadonlySet<TableName> = new Set([TABLE_NAME.UiEvents]);

/** Mirrored state tables in parent-first order (pull writes them in this order). */
export const MIRRORED_TABLES: readonly TableName[] = [
  TABLE_NAME.UserSettings,
  TABLE_NAME.UserExercises,
  TABLE_NAME.Workouts,
  TABLE_NAME.WorkoutExercises,
  TABLE_NAME.Sets,
  TABLE_NAME.Notes,
];
