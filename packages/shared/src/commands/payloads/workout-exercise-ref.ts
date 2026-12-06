import { z } from 'zod';

import { workoutExerciseSchema } from '../../model/workout';

/** RemoveExercise and UnskipExercise: the card id is the whole payload. */
export const workoutExerciseRefPayloadSchema = z.strictObject({
  workoutExerciseId: workoutExerciseSchema.shape.id,
});
export type WorkoutExerciseRefPayload = z.infer<typeof workoutExerciseRefPayloadSchema>;
