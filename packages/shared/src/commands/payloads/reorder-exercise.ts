import { z } from 'zod';

import { workoutSchema } from '../../model/workout';
import { REORDER_SOURCE } from '../../model/workout-constants';
import { distinctIdsSchema } from './fields';

/** ReorderExercise: every card of the workout in its new order; positions become 0..n-1. */
export const reorderExercisePayloadSchema = z.strictObject({
  workoutId: workoutSchema.shape.id,
  order: distinctIdsSchema,
  source: z.enum(REORDER_SOURCE),
});
export type ReorderExercisePayload = z.infer<typeof reorderExercisePayloadSchema>;
