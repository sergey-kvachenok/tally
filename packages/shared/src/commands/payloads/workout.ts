import { z } from 'zod';

import { stepChangeSchema } from '../../exercise/step-change';
import { PLANNED_SET_RULES, setNumbersShape, setValuesShape } from '../../model/exercise';
import { EXERCISE_SETS_MAX } from '../../model/exercise-constants';
import { NAMED_EXERCISE_RULES, namedExerciseShape } from '../../model/named-exercise';
import { keepsRowRules } from '../../model/table-shape/row-rules';
import {
  WORKOUT_EXERCISE_RULES,
  workoutExerciseSchema,
  WORKOUT_RULES,
  WORKOUT_STATE,
  workoutSchema,
  workoutSetSchema,
} from '../../model/workout';
import { hasNoRepeatedSet } from './exercise-form';
import { patchPayload } from './fields';

/** StartWorkout: the id of the new workout, when it began and the day it was there (localDayOf). */
export const startWorkoutPayloadSchema = z.strictObject(
  workoutSchema.pick({ id: true, startedAt: true, localDay: true }).shape,
);

const whichWorkout = workoutSchema.pick({ id: true }).shape;

/** FinishWorkout: which one, and the time of the tap. */
export const finishWorkoutPayloadSchema = z.strictObject({
  ...whichWorkout,
  finishedAt: workoutSchema.shape.finishedAt.unwrap(),
});

/** CancelWorkout: which one. */
export const cancelWorkoutPayloadSchema = z.strictObject(whichWorkout);

/** The sets a card starts with, in their order and in the units they were entered in. */
const startSetsSchema = z
  .array(
    z
      .strictObject({ id: workoutSetSchema.shape.id, ...setValuesShape })
      .superRefine(keepsRowRules(PLANNED_SET_RULES)),
  )
  .min(1)
  .max(EXERCISE_SETS_MAX)
  .superRefine(hasNoRepeatedSet);

/**
 * AddWorkoutExercise: the exercise and what its sets start with (startSets). What else the card keeps the
 * applier takes from the library.
 */
export const addWorkoutExercisePayloadSchema = z
  .strictObject({
    ...workoutExerciseSchema.pick({ id: true, workoutId: true }).shape,
    ...namedExerciseShape,
    sets: startSetsSchema,
  })
  .superRefine(keepsRowRules(NAMED_EXERCISE_RULES));

/** ChangeWorkoutWeightStep: which card, and the choice in its unit. */
export const changeWorkoutWeightStepPayloadSchema = z.strictObject({
  ...workoutExerciseSchema.pick({ id: true }).shape,
  change: stepChangeSchema,
});

/** AddWorkoutSet: the id of the new set, and of which card it is. */
export const addWorkoutSetPayloadSchema = z.strictObject(
  workoutSetSchema.pick({ id: true, workoutExerciseId: true }).shape,
);

const whichSet = workoutSetSchema.pick({ id: true }).shape;

/** EditWorkoutSet: the numbers of a set that change, in the units of its card. */
export const editWorkoutSetPayloadSchema = patchPayload(whichSet, setNumbersShape);

/** CompleteWorkoutSet: which set, and when it was done. */
export const completeWorkoutSetPayloadSchema = z.strictObject({
  ...whichSet,
  doneAt: workoutSetSchema.shape.doneAt.unwrap(),
});

/** DeleteWorkoutSet: which set. */
export const deleteWorkoutSetPayloadSchema = z.strictObject(whichSet);

/** RestoreWorkoutSet: a set as it was stored. */
export const restoreWorkoutSetPayloadSchema = z.strictObject(workoutSetSchema.shape);

const storedCardSetSchema = workoutSetSchema.omit({ workoutExerciseId: true });

/** A card as it is stored with its sets. */
export const storedCardsSchema = z.array(
  z
    .strictObject({
      ...workoutExerciseSchema.shape,
      sets: z.array(z.strictObject(storedCardSetSchema.shape)),
    })
    .superRefine(keepsRowRules(WORKOUT_EXERCISE_RULES)),
);
export type StoredCard = z.infer<typeof storedCardsSchema>[number];

/** A stored card with its sets. */
export const storedCardOf = (
  card: z.input<typeof workoutExerciseSchema>,
  sets: readonly z.input<typeof storedCardSetSchema>[],
): StoredCard => ({
  ...workoutExerciseSchema.parse(card),
  sets: sets.map((set) => storedCardSetSchema.parse(set)),
});

const WRONG_CARD_WORKOUT_MESSAGE = 'wrong_card_workout';

/** RestoreWorkout: a running workout with its cards and their sets as they were stored. */
export const restoreWorkoutPayloadSchema = z
  .strictObject({
    ...workoutSchema.shape,
    state: z.literal(WORKOUT_STATE.Running),
    cards: storedCardsSchema,
  })
  .superRefine(keepsRowRules(WORKOUT_RULES))
  .refine(({ id, cards }) => cards.every(({ workoutId }) => workoutId === id), {
    error: WRONG_CARD_WORKOUT_MESSAGE,
  });
