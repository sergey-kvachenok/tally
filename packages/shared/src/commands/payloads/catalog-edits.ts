import { z } from 'zod';

import { CATALOG_EDITS_RULES, editedCatalogExerciseSchema } from '../../model/exercise-edits';
import { keepsRowRules } from '../../model/table-shape/row-rules';
import { formSetsSchema, keepsSteps } from './exercise-form';
import { type StoredSet, storedSetsOf, storedSetsSchema } from './stored-sets';

/**
 * SaveCatalogExercise: all the edits of a catalog exercise with the sets the
 * user gave it, none of them when the sets are not edited (catalogEditsOf). What depends on what the
 * catalog says is checked by the applier.
 */
export const catalogEditsPayloadSchema = z
  .strictObject({ ...editedCatalogExerciseSchema.shape, sets: formSetsSchema })
  .superRefine(keepsRowRules(CATALOG_EDITS_RULES))
  .superRefine(keepsSteps);

/** RestoreCatalogExercise: the edits and their sets as they were stored. */
export const restoreCatalogExercisePayloadSchema = z
  .strictObject({ ...editedCatalogExerciseSchema.shape, sets: storedSetsSchema })
  .superRefine(keepsRowRules(CATALOG_EDITS_RULES));

/** The payload that brings the stored rows back, without their owner and their clocks. */
export const restoreCatalogExercisePayloadOf = (
  edits: z.input<typeof editedCatalogExerciseSchema>,
  sets: readonly StoredSet[],
): z.infer<typeof restoreCatalogExercisePayloadSchema> => ({
  ...editedCatalogExerciseSchema.parse(edits),
  sets: storedSetsOf(sets),
});

/** ResetCatalogExercise and UnarchiveCatalogExercise: which one. */
export const namedCatalogExercisePayloadSchema = z.strictObject(
  editedCatalogExerciseSchema.pick({ exerciseSlug: true }).shape,
);
