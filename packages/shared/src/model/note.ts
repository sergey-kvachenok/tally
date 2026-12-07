import { z } from 'zod';

import { ownedRowSchema, textSchema, uuidSchema } from './row-fields';

export const NOTE_TEXT_MAX_LENGTH = 4000;

/** Row of `notes` (0008): workout note (workoutExerciseId null) or exercise-in-workout note. */
export const noteSchema = ownedRowSchema.extend({
  workoutId: uuidSchema,
  workoutExerciseId: uuidSchema.nullable(),
  text: textSchema.min(1).max(NOTE_TEXT_MAX_LENGTH),
});
export type Note = z.infer<typeof noteSchema>;
