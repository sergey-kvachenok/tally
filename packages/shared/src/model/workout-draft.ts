import { z } from 'zod';

import { ownedRowSchema, uuidSchema } from './row-fields';
import { setSchema } from './set';

// Row of the phone-only `workout_drafts` table (local SQLite migration 7): the active row of
// a workout and the values typed into it before "✓". One row per workout: id = the workout's
// id. Written only by the local commands ActivateRow and SetDraft; it survives a restart and
// never reaches the server. null values = the placeholders show.

export const workoutDraftSchema = ownedRowSchema.extend({
  workoutExerciseId: uuidSchema,
  setId: uuidSchema,
  weightKg: setSchema.shape.weightKg,
  reps: setSchema.shape.reps,
});
export type WorkoutDraft = z.infer<typeof workoutDraftSchema>;
