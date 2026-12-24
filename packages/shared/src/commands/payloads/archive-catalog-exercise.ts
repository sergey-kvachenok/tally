import { z } from 'zod';

import { archivedExerciseSchema } from '../../model/archived-exercise';
import { CATALOG_EDITS_RULES, editedCatalogExerciseSchema } from '../../model/exercise-edits';
import { keepsRowRules } from '../../model/table-shape/row-rules';

/** ArchiveCatalogExercise: which one, and the id its row in the archive gets. */
export const archiveCatalogExercisePayloadSchema = z.strictObject(
  archivedExerciseSchema.omit({ userId: true }).shape,
);

/**
 * RearchiveCatalogExercise: the id its row in the archive had, and the row of its edits as it was. The
 * sets the user gave it are not in it: to leave the archive changes none of them.
 */
export const rearchiveCatalogExercisePayloadSchema = z.strictObject({
  id: archivedExerciseSchema.shape.id,
  edits: z
    .strictObject(editedCatalogExerciseSchema.shape)
    .superRefine(keepsRowRules(CATALOG_EDITS_RULES)),
});
