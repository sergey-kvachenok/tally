import { z } from 'zod';

import { timestampSchema } from '../../model/row-fields';
import { workoutExerciseSchema } from '../../model/workout';

/** SkipExercise: the card turns grey at skippedAt; again on a skipped card moves the time. */
export const skipExercisePayloadSchema = z.strictObject({
  workoutExerciseId: workoutExerciseSchema.shape.id,
  skippedAt: timestampSchema,
});
export type SkipExercisePayload = z.infer<typeof skipExercisePayloadSchema>;
