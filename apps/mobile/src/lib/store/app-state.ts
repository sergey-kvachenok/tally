import type {
  ArchivedExercise,
  ArchivedGroup,
  Exercise,
  ExerciseEdits,
  ExerciseEditSet,
  ExerciseSet,
  GroupPlace,
  OwnGroup,
  UserSettings,
  Workout,
  WorkoutExercise,
  WorkoutSet,
} from '@tally/shared/model';

import type { RowsById } from './stable-rows';

// What screens read: the settings, the groups, the user's own exercises, their edits of the catalog's,
// the archive and the running workout. Written only through store-writes.ts: a command patches exactly the rows
// it touched; the runtime start projects everything.

/** Per parent the ids of its rows, in their order. */
export type IdLists = Readonly<Record<string, readonly string[]>>;

/** The rows the store projects from SQLite. */
export type AppState = {
  readonly settings: UserSettings | null;
  /** The user's own groups, the places of groups and the groups in the archive, by the ids of the rows. */
  readonly ownGroups: RowsById<OwnGroup>;
  readonly groupPlaces: RowsById<GroupPlace>;
  readonly archivedGroups: RowsById<ArchivedGroup>;
  /** The own exercises by id. */
  readonly exercises: RowsById<Exercise>;
  /** Their sets by id, and per exercise the ids of its sets in their order. */
  readonly exerciseSets: RowsById<ExerciseSet>;
  readonly exerciseSetIds: IdLists;
  /** The user's edits of catalog exercises by the id of their row; their sets as those of the own ones. */
  readonly exerciseEdits: RowsById<ExerciseEdits>;
  readonly exerciseEditSets: RowsById<ExerciseEditSet>;
  readonly exerciseEditSetIds: IdLists;
  /** The exercises in the archive, of the catalog and own ones, by the id of the row that says so. */
  readonly archivedExercises: RowsById<ArchivedExercise>;
  /**
   * The workout that runs, its cards by id and in their order, and their sets the same way per card. Of the
   * history nothing is here: the store does not grow with it.
   */
  readonly runningWorkout: Workout | null;
  readonly workoutExercises: RowsById<WorkoutExercise>;
  readonly workoutExerciseIds: IdLists;
  readonly workoutSets: RowsById<WorkoutSet>;
  readonly workoutSetIds: IdLists;
};

export const INITIAL_APP_STATE: AppState = {
  settings: null,
  ownGroups: {},
  groupPlaces: {},
  archivedGroups: {},
  exercises: {},
  exerciseSets: {},
  exerciseSetIds: {},
  exerciseEdits: {},
  exerciseEditSets: {},
  exerciseEditSetIds: {},
  archivedExercises: {},
  runningWorkout: null,
  workoutExercises: {},
  workoutExerciseIds: {},
  workoutSets: {},
  workoutSetIds: {},
};
