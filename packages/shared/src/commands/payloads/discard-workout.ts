import { z } from 'zod';

import { workoutSchema } from '../../model/workout';
import { replacedWorkoutSchema } from './replaced-workout';

const SAME_WORKOUT_MESSAGE = 'replaced_is_discarded';

/**
 * DiscardWorkout: the running workout goes (the undo of a start). `replaced`, on the undo of
 * "Start new", brings back the workout that start replaced (never the discarded one itself).
 */
export const discardWorkoutPayloadSchema = z
  .strictObject({
    workoutId: workoutSchema.shape.id,
    replaced: z.exactOptional(replacedWorkoutSchema),
  })
  .refine((p) => p.replaced?.workoutId !== p.workoutId, { error: SAME_WORKOUT_MESSAGE });
export type DiscardWorkoutPayload = z.infer<typeof discardWorkoutPayloadSchema>;
