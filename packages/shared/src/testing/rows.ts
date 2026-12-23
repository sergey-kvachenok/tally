import { LOCALE } from '../model/constants';
import { EMPTY_EXERCISE_SETTINGS, type Exercise, type ExerciseSet } from '../model/exercise';
import { EXERCISE_TYPE } from '../model/exercise-constants';
import { initialSettings, type UserSettings } from '../model/user';
import { TEST_ID } from './ids';

// Row factories: a valid row of each table with deterministic ids; a test overrides only
// what it is about.

export const makeSettings = (overrides: Partial<UserSettings> = {}): UserSettings => ({
  ...initialSettings(TEST_ID.User, LOCALE.Ru),
  ...overrides,
});

/** An own exercise nobody set: weight × reps, no group, no workouts. */
export const makeExercise = (overrides: Partial<Exercise> = {}): Exercise => ({
  id: TEST_ID.Exercise,
  userId: TEST_ID.User,
  name: 'Жим в Смите',
  type: EXERCISE_TYPE.WeightReps,
  muscleGroup: null,
  ...EMPTY_EXERCISE_SETTINGS,
  workoutCount: 0,
  ...overrides,
});

/** The first set of that exercise, with nothing entered. */
export const makeExerciseSet = (overrides: Partial<ExerciseSet> = {}): ExerciseSet => ({
  id: TEST_ID.ExerciseSet,
  userId: TEST_ID.User,
  exerciseId: TEST_ID.Exercise,
  position: 0,
  weight: null,
  weightUnit: null,
  reps: null,
  timeSec: null,
  isCustomized: false,
  ...overrides,
});
