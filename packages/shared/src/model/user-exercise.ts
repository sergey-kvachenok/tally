import { z } from 'zod';

import { EXERCISE_STEP_DECIMAL, WEIGHT_UNIT } from './constants';
import { exerciseMuscleSchema, exerciseNameSchema } from './catalog';
import { EQUIPMENT, EXERCISE_DESCRIPTION_MAX_LENGTH, EXERCISE_TYPE } from './exercise-constants';
import {
  decimalSchema,
  nullableTimestampSchema,
  ownedRowSchema,
  textSchema,
  uuidSchema,
} from './row-fields';

// Rows of `user_exercises` and `user_exercise_muscles` (0004): the library layer over the
// catalog. null name / equipment / displayUnit = take the catalog or settings value.

/** A weight step of one unit; never converted (requirements "Weight step"). */
export const exerciseStepSchema = decimalSchema(EXERCISE_STEP_DECIMAL).positive();

export const userExerciseSchema = ownedRowSchema.extend({
  catalogId: uuidSchema.nullable(),
  name: exerciseNameSchema.nullable(),
  type: z.enum(EXERCISE_TYPE),
  equipment: z.enum(EQUIPMENT).nullable(),
  stepKg: exerciseStepSchema,
  stepLb: exerciseStepSchema,
  displayUnit: z.enum(WEIGHT_UNIT).nullable(),
  perSide: z.boolean(),
  progressionEnabled: z.boolean(),
  description: textSchema.max(EXERCISE_DESCRIPTION_MAX_LENGTH).nullable(),
  hidden: z.boolean(),
  archivedAt: nullableTimestampSchema,
  mergedInto: uuidSchema.nullable(),
});
export type UserExercise = z.infer<typeof userExerciseSchema>;

export const userExerciseMuscleSchema = exerciseMuscleSchema.extend({ userId: uuidSchema });
export type UserExerciseMuscle = z.infer<typeof userExerciseMuscleSchema>;
