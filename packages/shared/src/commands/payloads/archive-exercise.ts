import { z } from 'zod';

import { archivedExerciseSchema } from '../../model/archived-exercise';
import { EXERCISE_RULES, exerciseSchema } from '../../model/exercise';
import { CATALOG_EDITS_RULES, exerciseEditsSchema } from '../../model/exercise-edits';
import { NAMED_EXERCISE_RULES, namedExerciseShape } from '../../model/named-exercise';
import { keepsRowRules } from '../../model/table-shape/row-rules';

/**
 * The id the first row of edits gets if a catalog exercise comes back without a group: never one in use.
 * Of an own one nothing is written with it.
 */
const editsId = exerciseEditsSchema.shape.id;

/**
 * ArchiveExercise: which one, the id its row in the archive gets, and an id for its «Отменить»
 * (UnarchiveExercise).
 */
export const archiveExercisePayloadSchema = z
  .strictObject({ ...archivedExerciseSchema.shape, editsId })
  .superRefine(keepsRowRules(NAMED_EXERCISE_RULES));

/** UnarchiveExercise: which one. */
export const unarchiveExercisePayloadSchema = z
  .strictObject({ ...namedExerciseShape, editsId })
  .superRefine(keepsRowRules(NAMED_EXERCISE_RULES));

/**
 * RearchiveExercise: its row in the archive, and what the return without a group changed, as it was: the
 * row of an own exercise, or the row of the edits of a catalog one, null when there was none and the return
 * wrote the first, `editsId`. The sets are not in it: to leave the archive changes none of them.
 */
export const rearchiveExercisePayloadSchema = z
  .strictObject({
    ...archivedExerciseSchema.shape,
    editsId,
    edits: z
      .strictObject(exerciseEditsSchema.shape)
      .superRefine(keepsRowRules(CATALOG_EDITS_RULES))
      .nullable(),
    exercise: z
      .strictObject(exerciseSchema.shape)
      .superRefine(keepsRowRules(EXERCISE_RULES))
      .nullable(),
  })
  .superRefine(keepsRowRules(NAMED_EXERCISE_RULES));
