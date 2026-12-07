import { z } from 'zod';

import { WEIGHT_UNIT } from './constants';
import {
  nullableTimestampSchema,
  ownedRowSchema,
  positionSchema,
  positiveSecondsSchema,
  timestampSchema,
  uuidSchema,
} from './row-fields';
import { supersetFieldsSchema } from './template';
import { FINISH_KIND, SKIP_REASON, WORKOUT_EXERCISE_STATUS } from './workout-constants';

// Rows of the workout tables (0007, lifecycle_ts 0045). The active workout has finishedAt null;
// deletedAt is the trash; position is the actual card order.

export const workoutSchema = ownedRowSchema.extend({
  templateId: uuidSchema.nullable(),
  templateVersionId: uuidSchema.nullable(),
  programRoundItemId: uuidSchema.nullable(),
  startedAt: timestampSchema,
  finishedAt: nullableTimestampSchema,
  finishKind: z.enum(FINISH_KIND).nullable(),
  /**
   * Clock of the workout's lifecycle (start, finish, reopen, "Start new" and its undo): last
   * write wins between those only; edits, claims and logged sets never move it.
   */
  lifecycleTs: timestampSchema,
  defaultRestSec: positiveSecondsSchema,
  displayUnit: z.enum(WEIGHT_UNIT),
  activeDeviceId: uuidSchema.nullable(),
  deletedAt: nullableTimestampSchema,
});
export type Workout = z.infer<typeof workoutSchema>;

export const workoutSupersetGroupSchema = ownedRowSchema.extend(supersetFieldsSchema.shape).extend({
  workoutId: uuidSchema,
});
export type WorkoutSupersetGroup = z.infer<typeof workoutSupersetGroupSchema>;

export const workoutExerciseSchema = ownedRowSchema.extend({
  workoutId: uuidSchema,
  exerciseId: uuidSchema,
  position: positionSchema,
  plannedPosition: positionSchema.nullable(),
  status: z.enum(WORKOUT_EXERCISE_STATUS),
  skipReason: z.enum(SKIP_REASON).nullable(),
  skippedAt: nullableTimestampSchema,
  restSec: positiveSecondsSchema.nullable(),
  supersetGroupId: uuidSchema.nullable(),
  replacedFromExerciseId: uuidSchema.nullable(),
});
export type WorkoutExercise = z.infer<typeof workoutExerciseSchema>;

export const workoutPauseSchema = ownedRowSchema.extend({
  workoutId: uuidSchema,
  startedAt: timestampSchema,
  endedAt: nullableTimestampSchema,
});
export type WorkoutPause = z.infer<typeof workoutPauseSchema>;
