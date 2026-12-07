import { z } from 'zod';

import { setSchema } from '../../model/set';
import { workoutSchema } from '../../model/workout';

// Field groups the payload schemas share. Every field is picked from the row schema, so a
// payload validates exactly like the column it writes (0008 is the authority).

/** What a logged set records: the values, the unit the user typed, the rest around it. */
export const setLogValuesShape = setSchema.pick({
  weightKg: true,
  reps: true,
  seconds: true,
  distanceM: true,
  rpe: true,
  inputUnit: true,
  inputValue: true,
  plannedRestSec: true,
  actualRestSec: true,
}).shape;

/** Fields EditSet may change; set type and RPE have their own commands. */
export const setEditableShape = setSchema.pick({
  weightKg: true,
  reps: true,
  seconds: true,
  distanceM: true,
  inputUnit: true,
  inputValue: true,
  plannedRestSec: true,
  actualRestSec: true,
}).shape;

/** What a workout row starts with: StartWorkout, and a lost set's `restore` (its workout). */
export const workoutStartShape = workoutSchema.pick({
  templateId: true,
  templateVersionId: true,
  programRoundItemId: true,
  startedAt: true,
  defaultRestSec: true,
  displayUnit: true,
}).shape;
export type WorkoutStart = z.infer<z.ZodObject<typeof workoutStartShape>>;

/** The start fields of a workout row. */
export const workoutStartOf = (workout: WorkoutStart): WorkoutStart => ({
  templateId: workout.templateId,
  templateVersionId: workout.templateVersionId,
  programRoundItemId: workout.programRoundItemId,
  startedAt: workout.startedAt,
  defaultRestSec: workout.defaultRestSec,
  displayUnit: workout.displayUnit,
});

/** What a pending set is before it is logged: its number, type, unit and plan. */
export const setPlanShape = setSchema.pick({
  setNo: true,
  roundNo: true,
  setType: true,
  typeSource: true,
  inputUnit: true,
  plannedWeightKg: true,
  plannedReps: true,
  plannedSeconds: true,
  plannedRestSec: true,
}).shape;

/** Identifies a set and the card it belongs to; a mismatch is refused, never guessed. */
export const setRefShape = { setId: setSchema.shape.id, workoutExerciseId: setSchema.shape.id };

export const EMPTY_PATCH_MESSAGE = 'empty_patch';
export const DUPLICATE_MESSAGE = 'duplicate';

/** True when no value repeats: lists of ids and numbers in payloads never hold a duplicate. */
export const isUnique = (values: readonly unknown[]): boolean =>
  new Set(values).size === values.length;

/** A non-empty list of distinct ids (MarkSets*, ReorderExercise). */
export const distinctIdsSchema = z
  .array(setSchema.shape.id)
  .min(1)
  .refine(isUnique, { error: DUPLICATE_MESSAGE });

type ExactOptionalShape<P extends z.ZodRawShape> = { [K in keyof P]: z.ZodExactOptional<P[K]> };

/** Every field optional but never `undefined`: a key is either absent or a real value. */
const exactOptionalShape = <P extends z.ZodRawShape>(shape: P): ExactOptionalShape<P> =>
  Object.fromEntries(
    Object.entries(shape).map(([key, field]) => [key, z.exactOptional(field)]),
  ) as ExactOptionalShape<P>;

/**
 * A patch payload: the reference fields are required, the patch fields optional, and at least
 * one patch field must be present (an empty patch is refused, not ignored).
 */
export const patchPayload = <R extends z.ZodRawShape, P extends z.ZodRawShape>(ref: R, patch: P) =>
  z
    .strictObject({ ...ref, ...exactOptionalShape(patch) })
    .refine((value) => Object.keys(patch).some((key) => key in value), {
      error: EMPTY_PATCH_MESSAGE,
    });
