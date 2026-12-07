import { z } from 'zod';

import { LOCALES } from './constants';
import {
  EQUIPMENT,
  EXERCISE_NAME_MAX_LENGTH,
  OWN_EXERCISE_NAME_MAX_LENGTH,
  EXERCISE_TYPE,
  MUSCLE_GROUP,
  MUSCLE_ROLE,
} from './exercise-constants';
import { nullableTimestampSchema, textSchema, uuidSchema } from './row-fields';

// Rows of the catalog tables (0003). Shared reference data: no user_id, versioned by
// catalog_version so the phone pulls deltas.

export const catalogSlugSchema = z.string().regex(/^[a-z0-9-]{2,60}$/);
export const exerciseNameSchema = textSchema.min(1).max(EXERCISE_NAME_MAX_LENGTH);
/** The name a command may write to an own exercise (stricter than rows already stored). */
export const ownExerciseNameSchema = exerciseNameSchema.max(OWN_EXERCISE_NAME_MAX_LENGTH);

export const catalogExerciseSchema = z.object({
  id: uuidSchema,
  slug: catalogSlugSchema,
  type: z.enum(EXERCISE_TYPE),
  equipment: z.enum(EQUIPMENT),
  defaultStepKg: z.number().positive(),
  defaultStepLb: z.number().positive(),
  catalogVersion: z.int().positive(),
  retiredAt: nullableTimestampSchema,
});
export type CatalogExercise = z.infer<typeof catalogExerciseSchema>;

export const catalogExerciseNameSchema = z.object({
  exerciseId: uuidSchema,
  locale: z.enum(LOCALES),
  name: exerciseNameSchema,
});
export type CatalogExerciseName = z.infer<typeof catalogExerciseNameSchema>;

export const catalogExerciseSynonymSchema = z.object({
  exerciseId: uuidSchema,
  locale: z.enum(LOCALES),
  synonym: exerciseNameSchema,
});
export type CatalogExerciseSynonym = z.infer<typeof catalogExerciseSynonymSchema>;

export const exerciseMuscleSchema = z.object({
  exerciseId: uuidSchema,
  muscle: z.enum(MUSCLE_GROUP),
  role: z.enum(MUSCLE_ROLE),
});
/** Row of `catalog_exercise_muscles`; `user_exercise_muscles` adds userId (see user-exercise). */
export type ExerciseMuscle = z.infer<typeof exerciseMuscleSchema>;
