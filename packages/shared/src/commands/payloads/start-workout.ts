import { z } from 'zod';

import { workoutSchema } from '../../model/workout';

/** StartWorkout: creates the active workout row; cards arrive with AddExercise (S3). */
export const startWorkoutPayloadSchema = z.strictObject({
  workoutId: workoutSchema.shape.id,
  ...workoutSchema.pick({
    templateId: true,
    templateVersionId: true,
    programRoundItemId: true,
    startedAt: true,
    defaultRestSec: true,
    displayUnit: true,
  }).shape,
});
export type StartWorkoutPayload = z.infer<typeof startWorkoutPayloadSchema>;
