import { z } from 'zod';

import { timestampSchema } from '../../model/row-fields';
import { workoutSchema } from '../../model/workout';
import { FINISH_KIND } from '../../model/workout-constants';

/** FinishWorkout: manual finish or auto-close; finishedAt is never before startedAt. */
export const finishWorkoutPayloadSchema = z.strictObject({
  workoutId: workoutSchema.shape.id,
  finishedAt: timestampSchema,
  finishKind: z.enum(FINISH_KIND),
});
export type FinishWorkoutPayload = z.infer<typeof finishWorkoutPayloadSchema>;
