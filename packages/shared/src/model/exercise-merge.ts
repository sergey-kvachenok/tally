import { z } from 'zod';

import { nullableTimestampSchema, ownedRowSchema, timestampSchema, uuidSchema } from './row-fields';

/** Row of `exercise_merges` (0004): history moved from one exercise into another; undoable. */
export const exerciseMergeSchema = ownedRowSchema.extend({
  fromExerciseId: uuidSchema,
  intoExerciseId: uuidSchema,
  mergedAt: timestampSchema,
  undoneAt: nullableTimestampSchema,
});
export type ExerciseMerge = z.infer<typeof exerciseMergeSchema>;
