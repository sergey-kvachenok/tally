import { z } from 'zod';

import { ownedRowSchema, uuidSchema } from './row-fields';
import { setSchema } from './set';

// Row of the phone-only `workout_drafts` table (local SQLite migration 7): the active row of
// a workout and every value typed into it before "✓", as LogSet records them. One row per
// workout: id = the workout's id. Written only by the local commands ActivateRow and
// SetDraft; it survives a restart and never reaches the server. null = the placeholder shows
// (inputUnit null = the workout's unit).

/** The values of a set row a draft holds (the LogSet values without the rest). */
export const draftValuesSchema = setSchema.pick({
  weightKg: true,
  reps: true,
  seconds: true,
  distanceM: true,
  rpe: true,
  inputUnit: true,
  inputValue: true,
});
export type DraftValues = z.infer<typeof draftValuesSchema>;
export const DRAFT_VALUE_KEYS = Object.keys(
  draftValuesSchema.shape,
) as readonly (keyof DraftValues)[];

export const workoutDraftSchema = ownedRowSchema.extend({
  workoutExerciseId: uuidSchema,
  setId: uuidSchema,
  ...draftValuesSchema.shape,
  inputUnit: setSchema.shape.inputUnit.nullable(),
});
export type WorkoutDraft = z.infer<typeof workoutDraftSchema>;
