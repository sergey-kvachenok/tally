import { mergeRowChange, type RowChange, type StoredRow } from '@tally/shared/commands';
import type { TableName } from '@tally/shared/model';

import type { LocalDb, SqlValue } from './local-db';
import { fromSqlRow, toSqlRow } from './row-mapper';
import { primaryKeyOf, SERVER_ONLY_TABLES } from './table-schemas';

// Writes RowChange[] into the mirror with the shared last-write-wins rule (mergeRowChange):
// read the current row, merge, write the result. One transaction for the whole list.

const columnsCache = new WeakMap<LocalDb, Map<TableName, readonly string[]>>();

/** The table's SQLite columns; a server column the phone does not have yet is dropped. */
const columnsOf = (db: LocalDb, table: TableName): readonly string[] => {
  const perDb = columnsCache.get(db) ?? new Map<TableName, readonly string[]>();
  columnsCache.set(db, perDb);
  const known = perDb.get(table);
  if (known) return known;
  const columns = db.all(`PRAGMA table_info(${table})`).map((c) => String(c.name));
  perDb.set(table, columns);
  return columns;
};

/** Local clock columns a row may lack (settings have no updatedAt in the schema). */
const LOCAL_CLOCK_COLUMNS = ['updated_at', 'client_ts'] as const;

const upsert = (db: LocalDb, table: TableName, row: StoredRow, clientTs: string): void => {
  const columns = columnsOf(db, table);
  const values: Record<string, SqlValue> = { ...toSqlRow(row) };
  for (const clock of LOCAL_CLOCK_COLUMNS) {
    if (columns.includes(clock) && values[clock] == null) values[clock] = clientTs;
  }
  const names = columns.filter((c) => c in values);
  const key = primaryKeyOf(table);
  const updates = names.filter((c) => c !== key).map((c) => `${c} = excluded.${c}`);
  // ON CONFLICT DO UPDATE, never REPLACE: REPLACE deletes first and would cascade to children.
  db.run(
    `INSERT INTO ${table} (${names.join(', ')}) VALUES (${names.map(() => '?').join(', ')})
     ON CONFLICT (${key}) DO UPDATE SET ${updates.join(', ')}`,
    names.map((c) => values[c] ?? null),
  );
};

const writeOne = (db: LocalDb, change: RowChange): void => {
  const key = primaryKeyOf(change.table);
  const stored = db.all(`SELECT * FROM ${change.table} WHERE ${key} = ?`, [change.id])[0];
  const current = stored === undefined ? undefined : fromSqlRow(change.table, stored);
  const next = mergeRowChange(current, change);
  if (next === undefined) {
    if (current !== undefined) db.run(`DELETE FROM ${change.table} WHERE ${key} = ?`, [change.id]);
    return;
  }
  upsert(db, change.table, next, change.clientTs);
};

/** Applies the changes in order inside one transaction; server-only tables are skipped. */
export const writeRowChanges = (db: LocalDb, changes: readonly RowChange[]): void => {
  db.transaction(() => {
    for (const change of changes) {
      if (!SERVER_ONLY_TABLES.has(change.table)) writeOne(db, change);
    }
  });
};
