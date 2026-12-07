import { z } from 'zod';

import { DISTANCE_M_DECIMAL, WEIGHT_UNIT } from './constants';
import {
  decimalSchema,
  nonNegativeSecondsSchema,
  nullableTimestampSchema,
  ownedRowSchema,
  uuidSchema,
  weightKgSchema,
} from './row-fields';
import {
  RPE_MAX,
  RPE_MIN,
  RPE_STEP,
  SET_STATUS,
  SET_TYPE,
  SET_TYPE_SOURCE,
} from './workout-constants';

// Row of `sets` (0008). weightKg is the external weight only (bodyweight type: the add-on,
// negative = assistance). Rest timing follows the requirement "Rest does not start a set by itself".

export const rpeSchema = z.number().min(RPE_MIN).max(RPE_MAX).multipleOf(RPE_STEP);

export const setSchema = ownedRowSchema.extend({
  workoutExerciseId: uuidSchema,
  setNo: z.int().positive(),
  roundNo: z.int().positive().nullable(),
  setType: z.enum(SET_TYPE),
  typeSource: z.enum(SET_TYPE_SOURCE),
  status: z.enum(SET_STATUS),
  weightKg: weightKgSchema.nullable(),
  reps: z.int().nonnegative().nullable(),
  seconds: nonNegativeSecondsSchema.nullable(),
  distanceM: decimalSchema(DISTANCE_M_DECIMAL).nonnegative().nullable(),
  rpe: rpeSchema.nullable(),
  inputUnit: z.enum(WEIGHT_UNIT),
  /** The number as typed in inputUnit; same column type as the weights. */
  inputValue: weightKgSchema.nullable(),
  plannedWeightKg: weightKgSchema.nullable(),
  plannedReps: z.int().nonnegative().nullable(),
  plannedSeconds: nonNegativeSecondsSchema.nullable(),
  startedAt: nullableTimestampSchema,
  doneAt: nullableTimestampSchema,
  plannedRestSec: nonNegativeSecondsSchema.nullable(),
  actualRestSec: nonNegativeSecondsSchema.nullable(),
  /** Generated in SQL: max(actual - planned, 0). */
  restOverrunSec: nonNegativeSecondsSchema,
});
export type WorkoutSet = z.infer<typeof setSchema>;
