import { z } from 'zod';

import { workoutExerciseSchema } from '../../model/workout';
import { distinctIdsSchema } from './fields';

/** MarkSetsNotDone / MarkSetsPending: sets of one card flip between pending and not done. */
export const markSetsPayloadSchema = z.strictObject({
  workoutExerciseId: workoutExerciseSchema.shape.id,
  setIds: distinctIdsSchema,
});
export type MarkSetsPayload = z.infer<typeof markSetsPayloadSchema>;
