import { z } from 'zod';

import { editedExerciseSchema, EXERCISE_RULES } from '../../model/exercise';
import { keepsRowRules } from '../../model/table-shape/row-rules';
import { type StoredSet, storedSetsOf, storedSetsSchema } from './stored-sets';

/** DeleteExercise: which of the user's own. */
export const deleteExercisePayloadSchema = z.strictObject(
  editedExerciseSchema.pick({ id: true }).shape,
);

/** RestoreExercise: an own exercise and its sets as they were stored. */
export const restoreExercisePayloadSchema = z
  .strictObject({
    ...editedExerciseSchema.shape,
    sets: storedSetsSchema,
  })
  .superRefine(keepsRowRules(EXERCISE_RULES));

/** The payload that brings the stored rows back, without their owner and their clocks. */
export const restoreExercisePayloadOf = (
  exercise: z.input<typeof editedExerciseSchema>,
  sets: readonly StoredSet[],
): z.infer<typeof restoreExercisePayloadSchema> => ({
  ...editedExerciseSchema.parse(exercise),
  sets: storedSetsOf(sets),
});
