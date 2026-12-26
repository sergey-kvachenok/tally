import type { z } from 'zod';

import { archivedExerciseSchema } from '../archived-exercise';
import { EXERCISE_RULES, exerciseSchema, exerciseSetSchema, PLANNED_SET_RULES } from '../exercise';
import { CATALOG_EDITS_RULES, exerciseEditSetSchema, exerciseEditsSchema } from '../exercise-edits';
import { archivedGroupSchema, GROUP_ROW_RULES, groupPlaceSchema, ownGroupSchema } from '../group';
import { NAMED_EXERCISE_RULES } from '../named-exercise';
import { userSettingsSchema } from '../user';
import {
  WORKOUT_EXERCISE_RULES,
  WORKOUT_RULES,
  workoutExerciseSchema,
  workoutSchema,
  workoutSetSchema,
} from '../workout';
import type { RowRule } from './row-rules';
import type { TableName } from './table-facts';

// Per table of the user's rows: the schema of its stored row, under the table's name, a table before
// those whose rows belong to its rows. It owns which tables there are, their names, their order, and the
// names and types of their columns; what a schema does not say of a table is declared beside it
// (table-facts.ts).

export const ROW_SCHEMAS = {
  user_settings: userSettingsSchema,
  own_groups: ownGroupSchema,
  group_places: groupPlaceSchema,
  archived_groups: archivedGroupSchema,
  exercises: exerciseSchema,
  exercise_sets: exerciseSetSchema,
  exercise_edits: exerciseEditsSchema,
  exercise_edit_sets: exerciseEditSetSchema,
  archived_exercises: archivedExerciseSchema,
  workouts: workoutSchema,
  workout_exercises: workoutExerciseSchema,
  workout_sets: workoutSetSchema,
} as const satisfies Readonly<Record<string, z.ZodObject>>;

/** The rules between the fields of a row, for the tables that have any. */
export const ROW_RULES: Readonly<Partial<Record<TableName, readonly RowRule[]>>> = {
  group_places: GROUP_ROW_RULES,
  archived_groups: GROUP_ROW_RULES,
  exercises: EXERCISE_RULES,
  exercise_sets: PLANNED_SET_RULES,
  exercise_edits: CATALOG_EDITS_RULES,
  exercise_edit_sets: PLANNED_SET_RULES,
  archived_exercises: NAMED_EXERCISE_RULES,
  workouts: WORKOUT_RULES,
  workout_exercises: WORKOUT_EXERCISE_RULES,
};
