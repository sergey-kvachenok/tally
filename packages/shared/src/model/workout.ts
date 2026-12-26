import { z } from 'zod';

import { cardioFlagsShape } from './cardio-fields';
import { catalogExerciseRowShape } from './catalog-exercise-row';
import { DISTANCE_UNIT, WEIGHT_UNIT } from './constants';
import { OWN_STEP_RULE, setNumbersShape, setPlaceSchema, weightStepSchema } from './exercise';
import { EXERCISE_TYPE } from './exercise-constants';
import { placeSchemaOf, timestampSchema, uuidSchema } from './row-fields';
import type { RowRule } from './table-shape/row-rules';

// A workout, the exercises in it and their sets as they are stored (requirements 3.2;
// decisions/data-model.md, "Entities"). A row of an exercise in a workout is its card.

const WRONG_CARD_PLACE_MESSAGE = 'wrong_card_place';

/** A workout. It runs until it has an end; at most one does. */
export const workoutSchema = z.object({
  id: uuidSchema,
  startedAt: timestampSchema,
  finishedAt: timestampSchema.nullable(),
});
export type Workout = z.infer<typeof workoutSchema>;

/** An end before the start is a wrong row, whoever wrote it: a clock that was moved back gives none. */
export const WORKOUT_RULES: readonly RowRule<keyof Workout>[] = [
  { field: 'finishedAt', notBefore: 'startedAt' },
];

/** A workout runs while this field of it is empty: the one rule of the code, the index and the queries. */
export const RUNNING_WHILE_NULL = 'finishedAt' satisfies keyof Workout;

export const isRunning = (workout: Pick<Workout, typeof RUNNING_WHILE_NULL>): boolean =>
  workout[RUNNING_WHILE_NULL] === null;

/** The exercise a card is about: one of the catalog, or one of the user's own. */
export const cardExerciseShape = {
  exerciseSlug: catalogExerciseRowShape.exerciseSlug.nullable(),
  exerciseId: uuidSchema.nullable(),
};
export type CardExercise = z.infer<z.ZodObject<typeof cardExerciseShape>>;
export const CARD_EXERCISE_RULES: readonly RowRule<keyof CardExercise>[] = [
  { exactlyOne: ['exerciseSlug', 'exerciseId'] },
];

/**
 * How the sets of a card are read and stepped. It is what the library said when the exercise entered the
 * workout, and does not follow it afterwards; nothing is left to resolve.
 */
const cardSettingsShape = {
  type: z.enum(EXERCISE_TYPE),
  ...cardioFlagsShape,
  /** The units of every number of the sets. */
  weightUnit: z.enum(WEIGHT_UNIT),
  distanceUnit: z.enum(DISTANCE_UNIT),
  /** Of the offered steps, in `weightUnit`; the one to return to while the own step is chosen. */
  weightStep: weightStepSchema,
  /** The own step, in `weightUnit`; kept while another one is chosen. */
  ownWeightStep: weightStepSchema.nullable(),
  usesOwnWeightStep: z.boolean(),
};
export type CardSettings = z.infer<z.ZodObject<typeof cardSettingsShape>>;

export const workoutExerciseSchema = z.object({
  id: uuidSchema,
  workoutId: uuidSchema,
  position: placeSchemaOf(WRONG_CARD_PLACE_MESSAGE),
  ...cardExerciseShape,
  ...cardSettingsShape,
});
export type WorkoutExercise = z.infer<typeof workoutExerciseSchema>;

export const WORKOUT_EXERCISE_RULES: readonly RowRule<keyof WorkoutExercise>[] = [
  ...CARD_EXERCISE_RULES,
  OWN_STEP_RULE,
];

/** A set of a card: its numbers, in the units of the card, and when it was done. */
export const workoutSetSchema = z.object({
  id: uuidSchema,
  workoutExerciseId: uuidSchema,
  position: setPlaceSchema,
  ...setNumbersShape,
  /** The time of the first «Готово», which no later edit moves; null: not done. */
  doneAt: timestampSchema.nullable(),
});
export type WorkoutSet = z.infer<typeof workoutSetSchema>;
