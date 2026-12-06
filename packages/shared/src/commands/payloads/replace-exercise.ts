import { z } from 'zod';

import { workoutExerciseSchema } from '../../model/workout';
import { cardSetsSchema } from './card-sets';

/** ReplaceExercise: the card keeps its place; its exercise and sets are replaced. */
export const replaceExercisePayloadSchema = z.strictObject({
  workoutExerciseId: workoutExerciseSchema.shape.id,
  newExerciseId: workoutExerciseSchema.shape.exerciseId,
  sets: cardSetsSchema,
});
export type ReplaceExercisePayload = z.infer<typeof replaceExercisePayloadSchema>;
