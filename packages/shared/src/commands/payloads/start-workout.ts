import { z } from 'zod';

import { workoutSchema } from '../../model/workout';
import { workoutStartShape } from './fields';

/** StartWorkout: creates the active workout row; cards arrive with AddExercise (S3). */
export const startWorkoutPayloadSchema = z.strictObject({
  workoutId: workoutSchema.shape.id,
  ...workoutStartShape,
});
export type StartWorkoutPayload = z.infer<typeof startWorkoutPayloadSchema>;
