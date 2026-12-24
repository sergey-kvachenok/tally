import type { z } from 'zod';

import { archivedExerciseSchema } from '../archived-exercise';
import { EXERCISE_RULES, exerciseSchema, exerciseSetSchema, PLANNED_SET_RULES } from '../exercise';
import { CATALOG_EDITS_RULES, exerciseEditSetSchema, exerciseEditsSchema } from '../exercise-edits';
import { archivedGroupSchema, GROUP_ROW_RULES, groupPlaceSchema, ownGroupSchema } from '../group';
import type { TableName } from '../row-change-tables';
import { rowClockShape } from '../row-fields';
import { userSettingsSchema } from '../user';
import {
  WORKOUT_EXERCISE_RULES,
  workoutExerciseSchema,
  workoutSchema,
  workoutSetSchema,
} from '../workout';
import type { RowRule } from './row-rules';

// Per synced table: the schema of its stored row (the row schema plus the row clocks), under the
// table's name. It owns the table's column names and types and, through the generated DDL, its
// shape on the phone (SQLite) and on the server (Postgres). The table names are its own: the DDL
// is rendered without the allowlist, and the type below fails to compile when the allowlist
// names a table that has no row schema here.

/** Every allowlisted table has a row schema; other synced tables may have one too. */
type AllowlistedHaveRowSchemas = Readonly<Record<TableName, z.ZodObject>> &
  Readonly<Record<string, z.ZodObject>>;

export const ROW_SCHEMAS = {
  user_settings: userSettingsSchema.extend(rowClockShape),
  own_groups: ownGroupSchema.extend(rowClockShape),
  group_places: groupPlaceSchema.extend(rowClockShape),
  archived_groups: archivedGroupSchema.extend(rowClockShape),
  exercises: exerciseSchema.extend(rowClockShape),
  exercise_sets: exerciseSetSchema.extend(rowClockShape),
  exercise_edits: exerciseEditsSchema.extend(rowClockShape),
  exercise_edit_sets: exerciseEditSetSchema.extend(rowClockShape),
  archived_exercises: archivedExerciseSchema.extend(rowClockShape),
  workouts: workoutSchema.extend(rowClockShape),
  workout_exercises: workoutExerciseSchema.extend(rowClockShape),
  workout_sets: workoutSetSchema.extend(rowClockShape),
} as const satisfies AllowlistedHaveRowSchemas;

/** The rules between the fields of a row, for the tables that have any. */
export const ROW_RULES: { readonly [T in keyof typeof ROW_SCHEMAS]?: readonly RowRule[] } = {
  group_places: GROUP_ROW_RULES,
  archived_groups: GROUP_ROW_RULES,
  exercises: EXERCISE_RULES,
  exercise_sets: PLANNED_SET_RULES,
  exercise_edits: CATALOG_EDITS_RULES,
  exercise_edit_sets: PLANNED_SET_RULES,
  workout_exercises: WORKOUT_EXERCISE_RULES,
};
