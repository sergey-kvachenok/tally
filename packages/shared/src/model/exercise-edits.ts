import { z } from 'zod';

import { exerciseNameSchema } from './catalog';
import { CARDIO_FLAG } from './cardio-fields';
import {
  EMPTY_EXERCISE_SETTINGS,
  EXERCISE_SETTINGS_RULES,
  exerciseSettingsShape,
  setRowSchemaOf,
  workoutCountSchema,
} from './exercise';
import { EXERCISE_TYPE, MUSCLE_GROUP } from './exercise-constants';
import { uuidSchema } from './row-fields';
import type { RowRule } from './table-shape/row-rules';

// The user's edits of a catalog exercise as they are stored, apart from the catalog (requirements 2.3;
// decisions/data-model.md, "A catalog exercise is referred to directly"): one row per account and
// exercise. An empty field is not edited, so the exercise goes on having what the catalog says. Where
// the catalog says something the user can take away, a flag tells "edited to none" from "not edited".
// What a row comes to over the catalog, and what counts as an edit: exercise/catalog-edits.ts.

const catalogEditsShape = {
  /** The user's text, the same in every language. */
  name: exerciseNameSchema.nullable(),
  type: z.enum(EXERCISE_TYPE).nullable(),
  muscleGroup: z.enum(MUSCLE_GROUP).nullable(),
  changesMuscleGroup: z.boolean(),
  ...exerciseSettingsShape,
  /** Of the equipment that is chosen, or that none is. */
  changesEquipment: z.boolean(),
  changesCardioFields: z.boolean(),
};
export type CatalogEdits = z.infer<z.ZodObject<typeof catalogEditsShape>>;

export const CATALOG_EDITS_RULES: readonly RowRule<keyof CatalogEdits>[] = [
  ...EXERCISE_SETTINGS_RULES,
  { when: 'muscleGroup', field: 'changesMuscleGroup', must: 'set' },
  { when: 'equipment', field: 'changesEquipment', must: 'set' },
  { when: 'usesOwnEquipment', field: 'changesEquipment', must: 'set' },
  ...Object.values(CARDIO_FLAG).map(
    (flag) => ({ when: flag, field: 'changesCardioFields', must: 'set' }) as const,
  ),
];

/** No field is edited: a new row, and one whose edits were reset. */
export const NO_CATALOG_EDITS: CatalogEdits = {
  name: null,
  type: null,
  muscleGroup: null,
  changesMuscleGroup: false,
  ...EMPTY_EXERCISE_SETTINGS,
  changesEquipment: false,
  changesCardioFields: false,
};

export const exerciseEditsSchema = z.object({
  id: uuidSchema,
  userId: uuidSchema,
  /** The catalog exercise: its slug. */
  exerciseSlug: z.string(),
  ...catalogEditsShape,
  workoutCount: workoutCountSchema,
});
export type ExerciseEdits = z.infer<typeof exerciseEditsSchema>;

/** What the form of a catalog exercise edits of its row: the account and the number of workouts are not the form's. */
export const editedCatalogExerciseSchema = exerciseEditsSchema.omit({
  userId: true,
  workoutCount: true,
});

/** A set the user gave a catalog exercise. The sets are one edit: all of them are here, or none. */
export const exerciseEditSetSchema = setRowSchemaOf({ editsId: uuidSchema });
export type ExerciseEditSet = z.infer<typeof exerciseEditSetSchema>;
