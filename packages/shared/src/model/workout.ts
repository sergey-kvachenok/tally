import { z } from 'zod';

import { cardioFlagsShape } from './cardio-fields';
import { DISTANCE_UNIT, WEIGHT_UNIT } from './constants';
import { OWN_STEP_RULE, setNumbersShape, setPlaceSchema, weightStepSchema } from './exercise';
import { EXERCISE_TYPE } from './exercise-constants';
import { NAMED_EXERCISE_RULES, namedExerciseShape } from './named-exercise';
import { localDaySchema, placeSchemaOf, timestampSchema, uuidSchema } from './row-fields';
import type { RowRule } from './table-shape/row-rules';

// A workout, the exercises in it and their sets as they are stored (requirements 3.2;
// decisions/data-model.md, "Entities"). A row of an exercise in a workout is its card.

const WRONG_CARD_PLACE_MESSAGE = 'wrong_card_place';

/** What a workout is, apart from its times (decisions/data-model.md, "A workout is a row"). */
export const WORKOUT_STATE = { Running: 'running', Finished: 'finished' } as const;

/** A workout; at most one runs. */
export const workoutSchema = z.object({
  id: uuidSchema,
  state: z.enum(WORKOUT_STATE),
  startedAt: timestampSchema,
  /** Unknown too for a finished one, when the clock was set back before its start. */
  finishedAt: timestampSchema.nullable(),
  /** The day it was where the phone was when the workout began; nothing moves it later. */
  localDay: localDaySchema,
});
export type Workout = z.infer<typeof workoutSchema>;

/** What says that a workout runs: the one rule of the code, the index and the queries. */
export const RUNNING = {
  field: 'state',
  is: WORKOUT_STATE.Running,
} as const satisfies { readonly field: keyof Workout; readonly is: Workout['state'] };

/** A running workout has no end. One before the start is a wrong row, whoever wrote it. */
export const WORKOUT_RULES: readonly RowRule<keyof Workout>[] = [
  { when: RUNNING.field, is: RUNNING.is, field: 'finishedAt', must: 'empty' },
  { field: 'finishedAt', notBefore: 'startedAt' },
];

export const isRunning = (workout: Pick<Workout, typeof RUNNING.field>): boolean =>
  workout[RUNNING.field] === RUNNING.is;

/** What says that a workout is of the history. */
export const FINISHED = {
  field: RUNNING.field,
  is: WORKOUT_STATE.Finished,
} as const satisfies { readonly field: keyof Workout; readonly is: Workout['state'] };

export const isFinished = (workout: Pick<Workout, typeof FINISHED.field>): boolean =>
  workout[FINISHED.field] === FINISHED.is;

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
  ...namedExerciseShape,
  ...cardSettingsShape,
});
export type WorkoutExercise = z.infer<typeof workoutExerciseSchema>;

export const WORKOUT_EXERCISE_RULES: readonly RowRule<keyof WorkoutExercise>[] = [
  ...NAMED_EXERCISE_RULES,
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
