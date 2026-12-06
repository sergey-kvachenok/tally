import { z } from 'zod';

import { workoutSchema } from '../../model/workout';

/** ClaimWorkout: moves the active workout to a device; the inverse carries the previous one. */
export const claimWorkoutPayloadSchema = z.strictObject({
  workoutId: workoutSchema.shape.id,
  activeDeviceId: workoutSchema.shape.activeDeviceId,
});
export type ClaimWorkoutPayload = z.infer<typeof claimWorkoutPayloadSchema>;
