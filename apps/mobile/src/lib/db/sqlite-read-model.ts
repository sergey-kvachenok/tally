import type { ReadModel, TableRow } from '@tally/shared/commands';
import { inSetOrder } from '@tally/shared/exercise';
import {
  catalogExerciseRowShape,
  columnNamesOf,
  ROW_SCHEMAS,
  TABLE_NAME,
  type TableName,
} from '@tally/shared/model';
import { z } from 'zod';

import { readCatalogEntry } from './catalog-store';
import type { LocalDb, SqlValue } from './local-db';
import { fromSqlRow } from './row-mapper';
import { primaryKeyOf } from './table-schemas';
import { readStoredRows } from './write-row-changes';

// The shared ReadModel over the SQLite mirror: what dispatch gives the pure appliers and what
// the store projects. Synchronous, read-only; rows come back in row-schema (camelCase) shape.

/** The row of `table` whose key is `id`, or null. */
const oneOf = <T extends TableName>(db: LocalDb, table: T, id: SqlValue): TableRow[T] | null => {
  const row = db.all(`SELECT * FROM ${table} WHERE ${primaryKeyOf(table)} = ? LIMIT 1`, [id])[0];
  return row === undefined ? null : (fromSqlRow(table, row) as unknown as TableRow[T]);
};

type SetTable = typeof TABLE_NAME.ExerciseSets | typeof TABLE_NAME.ExerciseEditSets;

/** The rows of a table of sets whose column `parent` holds `id`, in their order. */
const setsOf = <T extends SetTable>(
  db: LocalDb,
  table: T,
  parent: string,
  id: string,
): readonly TableRow[T][] =>
  db
    .all(`SELECT * FROM ${table} WHERE ${parent} = ?`, [id])
    .map((row) => fromSqlRow(table, row) as unknown as TableRow[T])
    .sort(inSetOrder);

const { exerciseId: EXERCISE_ID } = columnNamesOf(ROW_SCHEMAS.exercise_sets);
const { editsId: EDITS_ID } = columnNamesOf(ROW_SCHEMAS.exercise_edit_sets);
const { userId: USER_ID, exerciseSlug: EXERCISE_SLUG } = columnNamesOf(
  z.object(catalogExerciseRowShape),
);

type CatalogExerciseTable = typeof TABLE_NAME.ExerciseEdits | typeof TABLE_NAME.ArchivedExercises;

/** The user's row of a catalog exercise: the table's unique index (LOCAL_INDEXES) refuses another. */
const ofCatalogExercise = <T extends CatalogExerciseTable>(
  db: LocalDb,
  table: T,
  userId: string,
  exerciseSlug: string,
): TableRow[T] | null => {
  const [row] = db.all(`SELECT * FROM ${table} WHERE ${USER_ID} = ? AND ${EXERCISE_SLUG} = ?`, [
    userId,
    exerciseSlug,
  ]);
  return row === undefined ? null : (fromSqlRow(table, row) as unknown as TableRow[T]);
};

export const createSqliteReadModel = (db: LocalDb, userId: string): ReadModel => ({
  userId,
  getSettings: (owner) => oneOf(db, TABLE_NAME.UserSettings, owner),
  getExercise: (id) => oneOf(db, TABLE_NAME.Exercises, id),
  getExerciseSets: (exerciseId) => setsOf(db, TABLE_NAME.ExerciseSets, EXERCISE_ID, exerciseId),
  getCatalogEntry: (slug) => readCatalogEntry(db, slug),
  getExerciseEdits: (exerciseSlug) =>
    ofCatalogExercise(db, TABLE_NAME.ExerciseEdits, userId, exerciseSlug),
  getExerciseEditSets: (editsId) => setsOf(db, TABLE_NAME.ExerciseEditSets, EDITS_ID, editsId),
  getArchivedExercise: (exerciseSlug) =>
    ofCatalogExercise(db, TABLE_NAME.ArchivedExercises, userId, exerciseSlug),
  rows: <T extends TableName>(table: T, ids?: readonly string[]) =>
    [...readStoredRows(db, table, ids).values()] as unknown as TableRow[T][],
});
