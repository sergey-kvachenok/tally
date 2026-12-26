import { z } from 'zod';

import { archivedExerciseSchema } from '../../model/archived-exercise';
import { CATALOG_EDITS_RULES, exerciseEditsSchema } from '../../model/exercise-edits';
import { keepsRowRules } from '../../model/table-shape/row-rules';

/** The id the first row of edits gets if the exercise comes back without a group: never one in use. */
const editsId = exerciseEditsSchema.shape.id;

/**
 * ArchiveCatalogExercise: which one, the id its row in the archive gets, and an id for its «Отменить»
 * (UnarchiveCatalogExercise).
 */
export const archiveCatalogExercisePayloadSchema = z.strictObject({
  ...archivedExerciseSchema.shape,
  editsId,
});

/** UnarchiveCatalogExercise: which one. */
export const unarchiveCatalogExercisePayloadSchema = z.strictObject({
  exerciseSlug: archivedExerciseSchema.shape.exerciseSlug,
  editsId,
});

/**
 * RearchiveCatalogExercise: its row in the archive, and the row of its edits as it was, null when there was
 * none and the return wrote the first, `editsId`. The sets the user gave it are not in it: to leave the
 * archive changes none of them.
 */
export const rearchiveCatalogExercisePayloadSchema = z.strictObject({
  ...archivedExerciseSchema.shape,
  editsId,
  edits: z
    .strictObject(exerciseEditsSchema.shape)
    .superRefine(keepsRowRules(CATALOG_EDITS_RULES))
    .nullable(),
});
