import type { Exercise, ExerciseSet } from '../../model/exercise';
import type { ExerciseEdits, ExerciseEditSet } from '../../model/exercise-edits';
import type { TABLE_NAME, TableName } from '../../model/row-change-tables';
import type { UserSettings } from '../../model/user';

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
  /** The sets of an own exercise, in their order (inSetOrder). */
  getExerciseSets(exerciseId: string): readonly ExerciseSet[];
  /** The rows of a table with the keys `ids`, or all of them, in no order: what a store projects. */
  rows<T extends TableName>(table: T, ids?: readonly string[]): readonly TableRow[T][];
};

/** Row type of every table a command writes; RowChange is typed through it. */
export type TableRow = {
  [TABLE_NAME.UserSettings]: UserSettings;
  [TABLE_NAME.Exercises]: Exercise;
  [TABLE_NAME.ExerciseSets]: ExerciseSet;
  [TABLE_NAME.ExerciseEdits]: ExerciseEdits;
  [TABLE_NAME.ExerciseEditSets]: ExerciseEditSet;
};
