import type { ApplyResult } from '../commands/apply/apply-result';
import type { RefusalReason } from '../commands/refusal';
import type { WorkoutSet } from '../model/set';
import { FINISH_KIND, SET_STATUS } from '../model/workout-constants';
import { testIsoAt } from './clock';
import { TEST_ID } from './ids';
import { createMemoryModel, type MemoryModel } from './memory-model';
import { makeSet, makeUserExercise, makeWorkout, makeWorkoutExercise } from './rows';

/** One workout (running, or finished at `finishedAt`) with one card holding `sets`. */
export const createWorkoutModel = (
  sets: readonly WorkoutSet[] = [],
  finishedAt: string | null = null,
): MemoryModel =>
  createMemoryModel({
    workouts: [
      makeWorkout(finishedAt === null ? {} : { finishedAt, finishKind: FINISH_KIND.Manual }),
    ],
    workout_exercises: [makeWorkoutExercise()],
    sets,
    user_exercises: [makeUserExercise()],
  });

/** The refusal of a result, or null when it applied. */
export const refusalOf = (result: ApplyResult): RefusalReason | null =>
  result.ok ? null : result.refusal;

/** The default set addressed as commands address it. */
export const TEST_SET_REF = { setId: TEST_ID.Set, workoutExerciseId: TEST_ID.Card } as const;

/** A pending set planned at 100 kg × 10 with 120 s rest. */
export const makePlannedSet = (): WorkoutSet =>
  makeSet({ plannedWeightKg: 100, plannedReps: 10, plannedRestSec: 120 });

/** A set logged at 100 kg × 10 one minute in, rested 150 s of 120 planned. */
export const makeDoneSet = (): WorkoutSet =>
  makeSet({
    status: SET_STATUS.Done,
    weightKg: 100,
    reps: 10,
    inputValue: 100,
    doneAt: testIsoAt(60),
    plannedRestSec: 120,
    actualRestSec: 150,
    restOverrunSec: 30,
  });
