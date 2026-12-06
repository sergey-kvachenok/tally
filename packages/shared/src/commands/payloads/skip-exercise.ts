import { z } from 'zod';

import { timestampSchema } from '../../model/row-fields';
import { workoutExerciseSchema } from '../../model/workout';

/** SkipExercise: the card turns grey with an optional reason; again on a skipped card = new reason. */
export const skipExercisePayloadSchema = z.strictObject({
  workoutExerciseId: workoutExerciseSchema.shape.id,
  reason: workoutExerciseSchema.shape.skipReason,
  skippedAt: timestampSchema,
});
export type SkipExercisePayload = z.infer<typeof skipExercisePayloadSchema>;
