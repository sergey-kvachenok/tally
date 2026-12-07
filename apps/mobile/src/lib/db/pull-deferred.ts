import { TABLE_NAME, type TableName } from '@tally/shared/model';
import { z } from 'zod';

import type { LocalDb } from './local-db';

// Server rows a pull or discard could not write (SQLite refused it, or a pending command holds
// the row or its natural key). The bookmark moves on; these are fetched again by id on every
// pull and flush until they are written or the server no longer has them.

export type DeferredRow = {
  readonly table: TableName;
  readonly id: string;
  /** The server row's client_ts when it was deferred (the clock of a later delete). */
  readonly clientTs: string;
};

const tableSchema = z.enum(TABLE_NAME);

/** Remembers the row; true when it was not deferred before (report it once). */
export const deferRow = (db: LocalDb, row: DeferredRow): boolean => {
  const known = isDeferred(db, row);
  db.run(
    `INSERT INTO pull_deferred (table_name, id, client_ts) VALUES (?, ?, ?)
     ON CONFLICT (table_name, id) DO UPDATE SET client_ts = excluded.client_ts`,
    [row.table, row.id, row.clientTs],
  );
  return !known;
};

export const isDeferred = (db: LocalDb, { table, id }: Pick<DeferredRow, 'table' | 'id'>) =>
  db.all('SELECT 1 FROM pull_deferred WHERE table_name = ? AND id = ?', [table, id]).length > 0;

export const clearDeferred = (db: LocalDb, { table, id }: Pick<DeferredRow, 'table' | 'id'>) => {
  db.run('DELETE FROM pull_deferred WHERE table_name = ? AND id = ?', [table, id]);
};

/** Every deferred row; a row of a table this version does not know is dropped. */
export const readDeferredRows = (db: LocalDb): readonly DeferredRow[] =>
  db.all('SELECT table_name, id, client_ts FROM pull_deferred').flatMap((row) => {
    const table = tableSchema.safeParse(row.table_name);
    if (table.success)
      return [{ table: table.data, id: String(row.id), clientTs: String(row.client_ts) }];
    db.run('DELETE FROM pull_deferred WHERE table_name = ?', [row.table_name ?? null]);
    return [];
  });

/** Marks an unreadable server copy of a deferred row reported; true the first time. */
export const markUnreadableReported = (
  db: LocalDb,
  { table, id }: Pick<DeferredRow, 'table' | 'id'>,
): boolean => {
  const where = 'table_name = ? AND id = ?';
  const fresh = db.all(`SELECT 1 FROM pull_deferred WHERE ${where} AND unreadable_reported = 0`, [
    table,
    id,
  ]);
  db.run(`UPDATE pull_deferred SET unreadable_reported = 1 WHERE ${where}`, [table, id]);
  return fresh.length > 0;
};
