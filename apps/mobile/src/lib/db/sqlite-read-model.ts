import type { ReadModel, TableRow } from '@tally/shared/commands';
import { TABLE_NAME, type TableName } from '@tally/shared/model';

import type { LocalDb, SqlValue } from './local-db';
import { fromSqlRow } from './row-mapper';

// The shared ReadModel over the SQLite mirror: what dispatch gives the pure appliers and what
// the store projects. Synchronous, read-only; rows come back in row-schema (camelCase) shape.

const oneOf = <T extends TableName>(
  db: LocalDb,
  table: T,
  where: string,
  params: readonly SqlValue[],
): TableRow[T] | null => {
  const row = db.all(`SELECT * FROM ${table} WHERE ${where} LIMIT 1`, params)[0];
  return row === undefined ? null : (fromSqlRow(table, row) as unknown as TableRow[T]);
};

export const createSqliteReadModel = (db: LocalDb, userId: string): ReadModel => ({
  userId,
  getSettings: (owner) => oneOf(db, TABLE_NAME.UserSettings, 'user_id = ?', [owner]),
});
