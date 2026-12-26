import type { z } from 'zod';

import { archivedExerciseSchema } from '../archived-exercise';
import { EXERCISE_RULES, exerciseSchema, exerciseSetSchema, PLANNED_SET_RULES } from '../exercise';
import { CATALOG_EDITS_RULES, exerciseEditSetSchema, exerciseEditsSchema } from '../exercise-edits';
import { archivedGroupSchema, GROUP_ROW_RULES, groupPlaceSchema, ownGroupSchema } from '../group';
import { rowClockShape } from '../row-fields';
import { userSettingsSchema } from '../user';
import {
  WORKOUT_EXERCISE_RULES,
  workoutExerciseSchema,
  workoutSchema,
  workoutSetSchema,
} from '../workout';
import type { RowRule } from './row-rules';
import type { TableName } from './table-facts';

// Per table of the user's rows: the schema of its stored row (the row schema plus the row clocks),
// under the table's name. It owns which tables there are, their names, and the names and types of
// their columns; what a schema does not say of a table is declared beside it (table-facts.ts).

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
} as const satisfies Readonly<Record<string, z.ZodObject>>;

/** The rules between the fields of a row, for the tables that have any. */
export const ROW_RULES: Readonly<Partial<Record<TableName, readonly RowRule[]>>> = {
  group_places: GROUP_ROW_RULES,
  archived_groups: GROUP_ROW_RULES,
  exercises: EXERCISE_RULES,
  exercise_sets: PLANNED_SET_RULES,
  exercise_edits: CATALOG_EDITS_RULES,
  exercise_edit_sets: PLANNED_SET_RULES,
  workout_exercises: WORKOUT_EXERCISE_RULES,
};
