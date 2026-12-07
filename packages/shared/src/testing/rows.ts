import { THEME_MODE, THEME_NAME, WEIGHT_UNIT } from '../model/constants';
import { EXERCISE_TYPE } from '../model/exercise-constants';
import type { Note } from '../model/note';
import type { WorkoutSet } from '../model/set';
import type { UserSettings } from '../model/user';
import type { UserExercise } from '../model/user-exercise';
import type { Workout, WorkoutExercise } from '../model/workout';
import {
  DEFAULT_OVERTIME_SIGNAL_SEC,
  SET_STATUS,
  SET_TYPE,
  SET_TYPE_SOURCE,
  WORKOUT_EXERCISE_STATUS,
} from '../model/workout-constants';
import { TEST_NOW } from './clock';
import { TEST_ID } from './ids';

// Row factories: a valid row of each table with deterministic ids and clocks; a test
// overrides only what it is about.

const DEFAULT_REST_SEC = 90;

const clocks = { createdAt: TEST_NOW, updatedAt: TEST_NOW, clientTs: TEST_NOW };

export const makeWorkout = (overrides: Partial<Workout> = {}): Workout => ({
  id: TEST_ID.Workout,
  userId: TEST_ID.User,
  templateId: null,
  templateVersionId: null,
  programRoundItemId: null,
  startedAt: TEST_NOW,
  finishedAt: null,
  finishKind: null,
  lifecycleTs: TEST_NOW,
  defaultRestSec: DEFAULT_REST_SEC,
  displayUnit: WEIGHT_UNIT.Kg,
  activeDeviceId: TEST_ID.Device,
  deletedAt: null,
  ...clocks,
  ...overrides,
});

export const makeWorkoutExercise = (overrides: Partial<WorkoutExercise> = {}): WorkoutExercise => ({
  id: TEST_ID.Card,
  userId: TEST_ID.User,
  workoutId: TEST_ID.Workout,
  exerciseId: TEST_ID.Exercise,
  position: 0,
  plannedPosition: 0,
  status: WORKOUT_EXERCISE_STATUS.Pending,
  skipReason: null,
  skippedAt: null,
  restSec: null,
  supersetGroupId: null,
  replacedFromExerciseId: null,
  ...clocks,
  ...overrides,
});

export const makeSet = (overrides: Partial<WorkoutSet> = {}): WorkoutSet => ({
  id: TEST_ID.Set,
  userId: TEST_ID.User,
  workoutExerciseId: TEST_ID.Card,
  setNo: 1,
  roundNo: null,
  setType: SET_TYPE.Work,
  typeSource: SET_TYPE_SOURCE.Auto,
  status: SET_STATUS.Pending,
  weightKg: null,
  reps: null,
  seconds: null,
  distanceM: null,
  rpe: null,
  inputUnit: WEIGHT_UNIT.Kg,
  inputValue: null,
  plannedWeightKg: null,
  plannedReps: null,
  plannedSeconds: null,
  startedAt: null,
  doneAt: null,
  plannedRestSec: null,
  actualRestSec: null,
  restOverrunSec: 0,
  ...clocks,
  ...overrides,
});

export const makeSettings = (overrides: Partial<UserSettings> = {}): UserSettings => ({
  userId: TEST_ID.User,
  displayUnit: WEIGHT_UNIT.Kg,
  defaultRestSec: DEFAULT_REST_SEC,
  progressionEnabled: true,
  soundEnabled: true,
  vibrationEnabled: true,
  overtimeSignalSec: DEFAULT_OVERTIME_SIGNAL_SEC,
  locale: null,
  theme: THEME_NAME.Chalk,
  themeMode: THEME_MODE.System,
  ...overrides,
});

/** An own weight × reps exercise with the default steps (2.5 kg / 5 lb). */
export const makeUserExercise = (overrides: Partial<UserExercise> = {}): UserExercise => ({
  id: TEST_ID.Exercise,
  userId: TEST_ID.User,
  catalogId: null,
  name: 'Bench press',
  type: EXERCISE_TYPE.WeightReps,
  equipment: null,
  stepKg: 2.5,
  stepLb: 5,
  displayUnit: null,
  perSide: false,
  progressionEnabled: true,
  description: null,
  hidden: false,
  archivedAt: null,
  mergedInto: null,
  ...clocks,
  ...overrides,
});

/** The workout note of the default workout. */
export const makeNote = (overrides: Partial<Note> = {}): Note => ({
  id: TEST_ID.Note,
  userId: TEST_ID.User,
  workoutId: TEST_ID.Workout,
  workoutExerciseId: null,
  text: 'Felt strong',
  ...clocks,
  ...overrides,
});
