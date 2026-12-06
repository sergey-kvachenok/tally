import { cardSetOf } from '../commands/apply/card-rows';
import type { PayloadOf } from '../commands/command';
import type { CardSet } from '../commands/payloads/card-sets';
import type { COMMAND_KIND } from '../commands/vocabulary';
import type { WorkoutSet } from '../model/set';
import { WORKOUT_EXERCISE_STATUS } from '../model/workout-constants';
import { TEST_ID } from './ids';
import { makeSet } from './rows';

// Payload factories of the card commands for shared and server tests: a test names the ids
// it is about and overrides only what it checks.

/** A planned pending set as AddExercise / ReplaceExercise carry it. */
export const makeCardSet = (overrides: Partial<WorkoutSet> = {}): CardSet =>
  cardSetOf(makeSet({ plannedWeightKg: 100, plannedReps: 5, plannedRestSec: 120, ...overrides }));

/** A new pending card of the default workout with the given sets. */
export const addExercisePayload = (
  workoutExerciseId: string,
  position: number,
  overrides: Partial<PayloadOf<typeof COMMAND_KIND.AddExercise>> = {},
): PayloadOf<typeof COMMAND_KIND.AddExercise> => ({
  workoutExerciseId,
  workoutId: TEST_ID.Workout,
  exerciseId: TEST_ID.Exercise,
  position,
  plannedPosition: null,
  status: WORKOUT_EXERCISE_STATUS.Pending,
  skipReason: null,
  skippedAt: null,
  restSec: null,
  supersetGroupId: null,
  replacedFromExerciseId: null,
  sets: [],
  note: null,
  ...overrides,
});

/** An own exercise as UpsertExercise creates it (steps 2.5 kg / 5 lb). */
export const upsertExercisePayload = (
  exerciseId: string,
  overrides: Partial<PayloadOf<typeof COMMAND_KIND.UpsertExercise>> = {},
): PayloadOf<typeof COMMAND_KIND.UpsertExercise> => ({
  exerciseId,
  catalogId: null,
  name: 'Leg press',
  type: 'weight_reps',
  equipment: null,
  stepKg: 2.5,
  stepLb: 5,
  displayUnit: null,
  perSide: false,
  progressionEnabled: true,
  description: null,
  ...overrides,
});

/** A replacement card for ReplaceExercise: new id, exercise, its sets; pending, no note. */
export const replacementCard = (
  workoutExerciseId: string,
  exerciseId: string,
  sets: readonly CardSet[] = [],
): PayloadOf<typeof COMMAND_KIND.ReplaceExercise>['card'] => ({
  workoutExerciseId,
  exerciseId,
  plannedPosition: null,
  status: WORKOUT_EXERCISE_STATUS.Pending,
  skipReason: null,
  skippedAt: null,
  restSec: null,
  supersetGroupId: null,
  sets: [...sets],
  note: null,
});
