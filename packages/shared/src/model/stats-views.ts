import { z } from 'zod';

import { EXERCISE_TYPE } from './exercise-constants';
import { timestampSchema, uuidSchema, weightKgSchema } from './row-fields';

// Rows of the statistics views (0011). Cached snapshots on the phone are marked as cache.

/** `v_exercise_session_stats`: one row per (workout, exercise) for graphs and sparklines. */
export const exerciseSessionStatsSchema = z.object({
  userId: uuidSchema,
  workoutId: uuidSchema,
  exerciseId: uuidSchema,
  templateId: uuidSchema.nullable(),
  startedAt: timestampSchema,
  type: z.enum(EXERCISE_TYPE),
  bestWeightKg: weightKgSchema.nullable(),
  bestReps: z.int().nullable(),
  bestE1rmKg: z.number().nullable(),
  volumeKg: z.number().nullable(),
  bestSeconds: z.int().nullable(),
  setsDone: z.int().nonnegative(),
  periodId: uuidSchema.nullable(),
});
export type ExerciseSessionStats = z.infer<typeof exerciseSessionStatsSchema>;

/** `v_exercise_summary`: the "Progress → Exercises" list row. */
export const exerciseSummarySchema = z.object({
  userId: uuidSchema,
  exerciseId: uuidSchema,
  lastWorkoutAt: timestampSchema,
  sessions: z.int().nonnegative(),
  latestValue: z.number().nullable(),
  delta8w: z.number().nullable(),
});
export type ExerciseSummary = z.infer<typeof exerciseSummarySchema>;
