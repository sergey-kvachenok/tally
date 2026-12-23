import type { ReadModel, TableRow } from '@tally/shared/commands';
import { inSetOrder } from '@tally/shared/exercise';
import {
  columnNamesOf,
  type ExerciseSet,
  ROW_SCHEMAS,
  TABLE_NAME,
  type TableName,
} from '@tally/shared/model';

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

const EXERCISE_ID = columnNamesOf(ROW_SCHEMAS.exercise_sets).exerciseId;

/** The sets of one exercise, in their order. */
const setsOf = (db: LocalDb, exerciseId: string): readonly ExerciseSet[] => {
  const table = TABLE_NAME.ExerciseSets;
  const rows = db.all(`SELECT * FROM ${table} WHERE ${EXERCISE_ID} = ?`, [exerciseId]);
  return rows.map((row) => fromSqlRow(table, row) as unknown as ExerciseSet).sort(inSetOrder);
};

export const createSqliteReadModel = (db: LocalDb, userId: string): ReadModel => ({
  userId,
  getSettings: (owner) => oneOf(db, TABLE_NAME.UserSettings, owner),
  getExercise: (id) => oneOf(db, TABLE_NAME.Exercises, id),
  getExerciseSets: (exerciseId) => setsOf(db, exerciseId),
  rows: <T extends TableName>(table: T, ids?: readonly string[]) =>
    [...readStoredRows(db, table, ids).values()] as unknown as TableRow[T][],
});
