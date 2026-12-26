import type { z } from 'zod';

import type { ArchivedExercise } from '../../model/archived-exercise';
import type { Exercise, ExerciseSet } from '../../model/exercise';
import type { ExerciseEdits, ExerciseEditSet } from '../../model/exercise-edits';
import type { TableName } from '../../model/row-change-tables';
import type { CatalogEntry } from '../../model/table-shape/catalog-tables';
import type { ROW_SCHEMAS } from '../../model/table-shape/row-schemas';
import type { UserSettings } from '../../model/user';
import type { Workout, WorkoutExercise, WorkoutSet } from '../../model/workout';
import type { PastSet } from '../../workout/past-times';

/**
 * The synchronous lookups a pure applier needs. The phone implements it over SQLite, tests
 * over createMemoryModel. Rows are camelCase row-schema shapes.
 */
export type ReadModel = {
  getSettings(): UserSettings | null;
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
  /** The row that says the exercise of a key (exerciseKeyOf) is in the archive; null: it is not. */
  getArchivedExercise(key: string): ArchivedExercise | null;
  getWorkout(id: string): Workout | null;
  /** The workout that runs: at most one. */
  getRunningWorkout(): Workout | null;
  /** How many workouts of the history the exercise of a key (exerciseKeyOf) stands in. */
  countFinishedWorkouts(key: string): number;
  /** Every set the exercise of a key has in the history, in no order: what pastTimesOf is made of. */
  getPastSets(key: string): readonly PastSet[];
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
  [T in TableName]: z.infer<(typeof ROW_SCHEMAS)[T]>;
};
