import { z } from 'zod';

import { CATALOG_EDITS_RULES, editedCatalogExerciseSchema } from '../../model/exercise-edits';
import { keepsRowRules } from '../../model/table-shape/row-rules';
import { formSetsSchema, keepsSteps } from './exercise-form';

/**
 * SaveCatalogExercise and RestoreCatalogExercise: all the edits of a catalog exercise with the sets the
 * user gave it, none of them when the sets are not edited (catalogEditsOf). What depends on what the
 * catalog says is checked by the applier.
 */
export const catalogEditsPayloadSchema = z
  .strictObject({ ...editedCatalogExerciseSchema.shape, sets: formSetsSchema })
  .superRefine(keepsRowRules(CATALOG_EDITS_RULES))
  .superRefine(keepsSteps);

/** ResetCatalogExercise and UnarchiveCatalogExercise: which one. */
export const namedCatalogExercisePayloadSchema = z.strictObject(
  editedCatalogExerciseSchema.pick({ exerciseSlug: true }).shape,
);
