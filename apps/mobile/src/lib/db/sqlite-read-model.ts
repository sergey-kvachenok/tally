import type { ReadModel, TableRow } from '@tally/shared/commands';
import { TABLE_NAME, type TableName } from '@tally/shared/model';

import type { LocalDb, SqlValue } from './local-db';
import { fromSqlRow } from './row-mapper';
import { primaryKeyOf } from './table-schemas';

// The shared ReadModel over the SQLite mirror: what dispatch gives the pure appliers and what
// the store projects. Synchronous, read-only; rows come back in row-schema (camelCase) shape.

/** The row of `table` whose key is `id`, or null. */
const oneOf = <T extends TableName>(db: LocalDb, table: T, id: SqlValue): TableRow[T] | null => {
  const row = db.all(`SELECT * FROM ${table} WHERE ${primaryKeyOf(table)} = ? LIMIT 1`, [id])[0];
  return row === undefined ? null : (fromSqlRow(table, row) as unknown as TableRow[T]);
};

export const createSqliteReadModel = (db: LocalDb, userId: string): ReadModel => ({
  userId,
  getSettings: (owner) => oneOf(db, TABLE_NAME.UserSettings, owner),
});
