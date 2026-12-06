import type { z } from 'zod';

import { timestampSchema } from '../../model/row-fields';
import { workoutSchema } from '../../model/workout';
import { patchPayload } from './fields';

/**
 * EditWorkout: the kg/lb toggle and history times. finishedAt only moves (never clears; that
 * is ReopenWorkout). The workout note is a notes row (AddNote with workoutExerciseId null).
 */
export const editWorkoutPayloadSchema = patchPayload(
  { workoutId: workoutSchema.shape.id },
  {
    startedAt: timestampSchema,
    finishedAt: timestampSchema,
    displayUnit: workoutSchema.shape.displayUnit,
  },
);
export type EditWorkoutPayload = z.infer<typeof editWorkoutPayloadSchema>;
