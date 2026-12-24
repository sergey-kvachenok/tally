import type { ArchivedExercise } from '../../model/archived-exercise';
import type { Exercise, ExerciseSet } from '../../model/exercise';
import type { ExerciseEdits, ExerciseEditSet } from '../../model/exercise-edits';
import type { TABLE_NAME, TableName } from '../../model/row-change-tables';
import type { CatalogEntry } from '../../model/table-shape/catalog-tables';
import type { ArchivedGroup, GroupPlace, OwnGroup } from '../../model/group';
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
  /** A catalog exercise as the catalog has it, a retired one too. */
  getCatalogEntry(slug: string): CatalogEntry | null;
  /** The user's row of a catalog exercise: at most one. */
  getExerciseEdits(exerciseSlug: string): ExerciseEdits | null;
  /** The sets the user gave it, in their order (inSetOrder). */
  getExerciseEditSets(editsId: string): readonly ExerciseEditSet[];
  /** The row that says a catalog exercise is in the archive; null: it is not. */
  getArchivedExercise(exerciseSlug: string): ArchivedExercise | null;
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
};
