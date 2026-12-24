import { z } from 'zod';

import { PLANNED_SET_RULES, setNumbersShape, setValuesShape } from '../../model/exercise';
import { EXERCISE_SETS_MAX } from '../../model/exercise-constants';
import { keepsRowRules } from '../../model/table-shape/row-rules';
import {
  CARD_EXERCISE_RULES,
  cardExerciseShape,
  WORKOUT_EXERCISE_RULES,
  workoutExerciseSchema,
  workoutSchema,
  workoutSetSchema,
} from '../../model/workout';
import { hasNoRepeatedSet } from './exercise-form';
import { patchPayload } from './fields';

/** StartWorkout: the id of the new workout and when it began. */
export const startWorkoutPayloadSchema = z.strictObject(
  workoutSchema.pick({ id: true, startedAt: true }).shape,
);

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
    ...cardExerciseShape,
    sets: startSetsSchema,
  })
  .superRefine(keepsRowRules(CARD_EXERCISE_RULES));

const whichSet = workoutSetSchema.pick({ id: true }).shape;

/** EditWorkoutSet: the numbers of a set that change, in the units of its card. */
export const editWorkoutSetPayloadSchema = patchPayload(whichSet, setNumbersShape);

/** CompleteWorkoutSet: which set, and when it was done. */
export const completeWorkoutSetPayloadSchema = z.strictObject({
  ...whichSet,
  doneAt: workoutSetSchema.shape.doneAt.unwrap(),
});

const storedCardSetSchema = workoutSetSchema.omit({ userId: true, workoutExerciseId: true });

/** A card as it is stored with its sets; whose it is, the command says. */
const storedCardSchema = workoutExerciseSchema.omit({ userId: true });
export const storedCardsSchema = z.array(
  z
    .strictObject({
      ...storedCardSchema.shape,
      sets: z.array(z.strictObject(storedCardSetSchema.shape)),
    })
    .superRefine(keepsRowRules(WORKOUT_EXERCISE_RULES)),
);
export type StoredCard = z.infer<typeof storedCardsSchema>[number];

/** A stored card without its owner and its clocks. */
export const storedCardOf = (
  card: z.input<typeof storedCardSchema>,
  sets: readonly z.input<typeof storedCardSetSchema>[],
): StoredCard => ({
  ...storedCardSchema.parse(card),
  sets: sets.map((set) => storedCardSetSchema.parse(set)),
});
