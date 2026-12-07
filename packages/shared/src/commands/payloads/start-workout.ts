import { z } from 'zod';

import { workoutSchema } from '../../model/workout';
import { workoutStartShape } from './fields';

/**
 * StartWorkout: creates the active workout row; cards arrive with AddExercise (S3).
 * `replaces` ("Start new") names the workout this one closes if it is still running on the
 * server: finished automatically when it has done sets, else gone (decisions/commands.md).
 */
export const startWorkoutPayloadSchema = z.strictObject({
  workoutId: workoutSchema.shape.id,
  ...workoutStartShape,
  replaces: z.exactOptional(workoutSchema.shape.id),
});
export type StartWorkoutPayload = z.infer<typeof startWorkoutPayloadSchema>;
