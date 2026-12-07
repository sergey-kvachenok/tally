import { z } from 'zod';

import { workoutSchema } from '../../model/workout';
import { replacedWorkoutSchema } from './replaced-workout';

/**
 * DiscardWorkout: the running workout goes ("Start new" before S3.1, the undo of a start).
 * `replaced`, on the undo of a start that replaced a workout, brings that workout back.
 */
export const discardWorkoutPayloadSchema = z.strictObject({
  workoutId: workoutSchema.shape.id,
  replaced: z.exactOptional(replacedWorkoutSchema),
});
export type DiscardWorkoutPayload = z.infer<typeof discardWorkoutPayloadSchema>;
