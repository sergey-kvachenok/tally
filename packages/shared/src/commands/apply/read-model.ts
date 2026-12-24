import type { ArchivedExercise } from '../../model/archived-exercise';
import type { Exercise, ExerciseSet } from '../../model/exercise';
import type { ExerciseEdits, ExerciseEditSet } from '../../model/exercise-edits';
import type { TABLE_NAME, TableName } from '../../model/row-change-tables';
import type { CatalogEntry } from '../../model/table-shape/catalog-tables';
import type { ArchivedGroup, GroupPlace, OwnGroup } from '../../model/group';
import type { UserSettings } from '../../model/user';
import type { Workout, WorkoutExercise, WorkoutSet } from '../../model/workout';

/**
 * The synchronous lookups a pure applier needs. The phone implements it over SQLite, tests
 * over createMemoryModel. Rows are camelCase row-schema shapes.
 */
export type ReadModel = {
  /** The owner whose state this model holds (auth.uid() on the server). */
  readonly userId: string;
  getSettings(userId: string): UserSettings | null;
  /** An own exercise. */
  getExercise(id: string): Exercise | null;
  /** The sets of an own exercise, in their order (inPlaceOrder). */
  getExerciseSets(exerciseId: string): readonly ExerciseSet[];
  /** A catalog exercise as the catalog has it, a retired one too. */
  getCatalogEntry(slug: string): CatalogEntry | null;
  /** The user's row of a catalog exercise: at most one. */
  getExerciseEdits(exerciseSlug: string): ExerciseEdits | null;
  /** The sets the user gave it, in their order (inPlaceOrder). */
  getExerciseEditSets(editsId: string): readonly ExerciseEditSet[];
  /** The row that says a catalog exercise is in the archive; null: it is not. */
  getArchivedExercise(exerciseSlug: string): ArchivedExercise | null;
  getWorkout(id: string): Workout | null;
  /** The workout of the owner that runs: at most one. */
  getRunningWorkout(userId: string): Workout | null;
  /** The card of an exercise in a workout. */
  getWorkoutExercise(id: string): WorkoutExercise | null;
  /** The cards of a workout, in their order (inPlaceOrder). */
  getWorkoutExercises(workoutId: string): readonly WorkoutExercise[];
  getWorkoutSet(id: string): WorkoutSet | null;
  /** The sets of the cards, those of each in their order (inPlaceOrder). */
  getWorkoutSets(workoutExerciseIds: readonly string[]): readonly WorkoutSet[];
  /** The rows of a table with the keys `ids`, or all of them, in no order: what a store projects. */
  rows<T extends TableName>(table: T, ids?: readonly string[]): readonly TableRow[T][];
};

/** Row type of every table a command writes; RowChange is typed through it. */
export type TableRow = {
  [TABLE_NAME.UserSettings]: UserSettings;
  [TABLE_NAME.OwnGroups]: OwnGroup;
  [TABLE_NAME.GroupPlaces]: GroupPlace;
  [TABLE_NAME.ArchivedGroups]: ArchivedGroup;
  [TABLE_NAME.Exercises]: Exercise;
  [TABLE_NAME.ExerciseSets]: ExerciseSet;
  [TABLE_NAME.ExerciseEdits]: ExerciseEdits;
  [TABLE_NAME.ExerciseEditSets]: ExerciseEditSet;
  [TABLE_NAME.ArchivedExercises]: ArchivedExercise;
  [TABLE_NAME.Workouts]: Workout;
  [TABLE_NAME.WorkoutExercises]: WorkoutExercise;
  [TABLE_NAME.WorkoutSets]: WorkoutSet;
};
