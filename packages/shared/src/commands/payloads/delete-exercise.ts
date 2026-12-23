import { z } from 'zod';

import {
  editedExerciseSchema,
  EXERCISE_SETTINGS_RULES,
  exerciseSetSchema,
  PLANNED_SET_RULES,
} from '../../model/exercise';
import { keepsRowRules } from '../../model/table-shape/row-rules';

/** DeleteExercise: which of the user's own. */
export const deleteExercisePayloadSchema = z.strictObject(
  editedExerciseSchema.pick({ id: true }).shape,
);

/** A set as it is stored; whose it is, the exercise beside it says. */
const storedSetSchema = exerciseSetSchema.omit({ userId: true, exerciseId: true });

/**
 * RestoreExercise: an own exercise and its sets as they were stored, each at its place. What a table
 * holds is taken, not only what a form saves: after «Убрать» an exercise may have a set too many, or one
 * of another type (decisions/offline.md, "The user decides about a refusal"), and «Отменить» brings back
 * that too.
 */
export const restoreExercisePayloadSchema = z
  .strictObject({
    ...editedExerciseSchema.shape,
    sets: z.array(
      z.strictObject(storedSetSchema.shape).superRefine(keepsRowRules(PLANNED_SET_RULES)),
    ),
  })
  .superRefine(keepsRowRules(EXERCISE_SETTINGS_RULES));

/** The payload that brings the stored rows back, without their owner and their clocks. */
export const restoreExercisePayloadOf = (
  exercise: z.input<typeof editedExerciseSchema>,
  sets: readonly z.input<typeof storedSetSchema>[],
): z.infer<typeof restoreExercisePayloadSchema> => ({
  ...editedExerciseSchema.parse(exercise),
  sets: sets.map((set) => storedSetSchema.parse(set)),
});
