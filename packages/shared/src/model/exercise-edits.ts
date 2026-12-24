import { z } from 'zod';

import { exerciseNameSchema } from './catalog';
import { catalogExerciseRowShape } from './catalog-exercise-row';
import { CARDIO_FLAG } from './cardio-fields';
import {
  EMPTY_EXERCISE_SETTINGS,
  EXERCISE_SETTINGS_RULES,
  exerciseSettingsShape,
  setRowSchemaOf,
} from './exercise';
import { EXERCISE_TYPE } from './exercise-constants';
import { GROUP_RULES, groupShape, NO_GROUP } from './group';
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
  ...groupShape,
  /** Of the group of either kind. */
  changesGroup: z.boolean(),
  ...exerciseSettingsShape,
  /** Of the equipment that is chosen, or that none is. */
  changesEquipment: z.boolean(),
  changesCardioFields: z.boolean(),
};
export type CatalogEdits = z.infer<z.ZodObject<typeof catalogEditsShape>>;

export const CATALOG_EDITS_RULES: readonly RowRule<keyof CatalogEdits>[] = [
  ...GROUP_RULES,
  ...EXERCISE_SETTINGS_RULES,
  { when: 'muscleGroup', field: 'changesGroup', must: 'set' },
  { when: 'ownGroupId', field: 'changesGroup', must: 'set' },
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
  ...NO_GROUP,
  changesGroup: false,
  ...EMPTY_EXERCISE_SETTINGS,
  changesEquipment: false,
  changesCardioFields: false,
};

export const exerciseEditsSchema = z.object({
  ...catalogExerciseRowShape,
  ...catalogEditsShape,
});
export type ExerciseEdits = z.infer<typeof exerciseEditsSchema>;

/** What the form of a catalog exercise edits of its row: the account is not the form's. */
export const editedCatalogExerciseSchema = exerciseEditsSchema.omit({ userId: true });

/** A set the user gave a catalog exercise. The sets are one edit: all of them are here, or none. */
export const exerciseEditSetSchema = setRowSchemaOf({ editsId: uuidSchema });
export type ExerciseEditSet = z.infer<typeof exerciseEditSetSchema>;
