import { nextGroupPlace } from '../exercise/groups';
import { EMPTY_SET_VALUES, newSet } from '../exercise/set-editor';
import type { ArchivedExercise } from '../model/archived-exercise';
import { LOCALE } from '../model/constants';
import { EMPTY_EXERCISE_SETTINGS, type Exercise, type ExerciseSet } from '../model/exercise';
import {
  type ExerciseEdits,
  type ExerciseEditSet,
  NO_CATALOG_EDITS,
} from '../model/exercise-edits';
import { EXERCISE_TYPE } from '../model/exercise-constants';
import { type ArchivedGroup, type GroupPlace, NO_GROUP, type OwnGroup } from '../model/group';
import { initialSettings, type UserSettings } from '../model/user';
import type { Workout, WorkoutExercise, WorkoutSet } from '../model/workout';
import { setNumbersOf } from '../workout/card-sets';
import { cardSettingsOf } from '../workout/entry';
import { SQUAT } from './catalog';
import { TEST_NOW } from './clock';
import { TEST_ID } from './ids';

// Row factories: a valid row of each table with deterministic ids; a test overrides only
// what it is about.

export const makeSettings = (overrides: Partial<UserSettings> = {}): UserSettings => ({
  ...initialSettings(TEST_ID.User, LOCALE.Ru),
  ...overrides,
});

/** An own exercise nobody set: weight × reps, no group. */
export const makeExercise = (overrides: Partial<Exercise> = {}): Exercise => ({
  id: TEST_ID.Exercise,
  userId: TEST_ID.User,
  name: 'Жим в Смите',
  type: EXERCISE_TYPE.WeightReps,
  ...NO_GROUP,
  ...EMPTY_EXERCISE_SETTINGS,
  ...overrides,
});

/** The first set of that exercise, with nothing entered. */
export const makeExerciseSet = (overrides: Partial<ExerciseSet> = {}): ExerciseSet => ({
  ...newSet(TEST_ID.ExerciseSet),
  userId: TEST_ID.User,
  exerciseId: TEST_ID.Exercise,
  position: 0,
  ...overrides,
});

/** The row of a catalog exercise in which nothing is edited: «Присед». */
export const makeExerciseEdits = (overrides: Partial<ExerciseEdits> = {}): ExerciseEdits => ({
  id: TEST_ID.ExerciseEdits,
  userId: TEST_ID.User,
  exerciseSlug: SQUAT.slug,
  ...NO_CATALOG_EDITS,
  ...overrides,
});

/** The first set the user gave that exercise, with nothing entered. */
export const makeExerciseEditSet = (overrides: Partial<ExerciseEditSet> = {}): ExerciseEditSet => ({
  ...newSet(TEST_ID.ExerciseEditSet),
  userId: TEST_ID.User,
  editsId: TEST_ID.ExerciseEdits,
  position: 0,
  ...overrides,
});

/** «Присед» in the archive. */
export const makeArchivedExercise = (
  overrides: Partial<ArchivedExercise> = {},
): ArchivedExercise => ({
  id: TEST_ID.ArchivedExercise,
  userId: TEST_ID.User,
  exerciseSlug: SQUAT.slug,
  ...overrides,
});

/** An own group: «Мои базовые». */
export const makeOwnGroup = (overrides: Partial<OwnGroup> = {}): OwnGroup => ({
  id: TEST_ID.OwnGroup,
  userId: TEST_ID.User,
  name: 'Мои базовые',
  ...overrides,
});

/** Its place, the first after the muscle groups. */
export const makeGroupPlace = (overrides: Partial<GroupPlace> = {}): GroupPlace => ({
  id: TEST_ID.GroupPlace,
  userId: TEST_ID.User,
  ...NO_GROUP,
  ownGroupId: TEST_ID.OwnGroup,
  position: nextGroupPlace([]),
  ...overrides,
});

/** That group in the archive. */
export const makeArchivedGroup = (overrides: Partial<ArchivedGroup> = {}): ArchivedGroup => ({
  id: TEST_ID.ArchivedGroup,
  userId: TEST_ID.User,
  ...NO_GROUP,
  ownGroupId: TEST_ID.OwnGroup,
  ...overrides,
});

/** The running workout. */
export const makeWorkout = (overrides: Partial<Workout> = {}): Workout => ({
  id: TEST_ID.Workout,
  userId: TEST_ID.User,
  startedAt: TEST_NOW,
  finishedAt: null,
  ...overrides,
});

/** The own exercise nobody set (makeExercise) as the first card of that workout. */
export const makeWorkoutExercise = (overrides: Partial<WorkoutExercise> = {}): WorkoutExercise => ({
  id: TEST_ID.WorkoutExercise,
  userId: TEST_ID.User,
  workoutId: TEST_ID.Workout,
  position: 0,
  exerciseSlug: null,
  exerciseId: TEST_ID.Exercise,
  ...cardSettingsOf(makeExercise(), makeSettings()),
  ...overrides,
});

/** The first set of that card, with nothing entered and not done. */
export const makeWorkoutSet = (overrides: Partial<WorkoutSet> = {}): WorkoutSet => ({
  id: TEST_ID.WorkoutSet,
  userId: TEST_ID.User,
  workoutExerciseId: TEST_ID.WorkoutExercise,
  position: 0,
  ...setNumbersOf(EMPTY_SET_VALUES),
  doneAt: null,
  ...overrides,
});
