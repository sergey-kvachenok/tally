import { z } from 'zod';

import { workoutSchema } from '../../model/workout';

/** DiscardWorkout and ReopenWorkout: the workout id is the whole payload. */
export const workoutRefPayloadSchema = z.strictObject({ workoutId: workoutSchema.shape.id });
export type WorkoutRefPayload = z.infer<typeof workoutRefPayloadSchema>;
