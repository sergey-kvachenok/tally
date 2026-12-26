import { mergeRowChange, type RowWrite, type StoredRow } from '@tally/shared/commands';
import type { TableName } from '@tally/shared/model';

import type { LocalDb, SqlValue } from './local-db';
import { fromSqlRow, toSqlRow } from './row-mapper';
import { chunked, sqlList } from './sql-list';
import { primaryKeyOf } from './table-schemas';
import { upsertRows } from './upsert-rows';

// Writes RowWrite[] (a command's changes, or the rows of a start) with the shared rule
// (mergeRowChange): per table one read of the current rows, merge in order, one delete and one upsert.
// One transaction for the whole list; never a statement per row.

const columnsCache = new WeakMap<LocalDb, Map<TableName, readonly string[]>>();

/** The table's SQLite columns; a field the phone has no column for is dropped. */
const columnsOf = (db: LocalDb, table: TableName): readonly string[] => {
  const perDb = columnsCache.get(db) ?? new Map<TableName, readonly string[]>();
  columnsCache.set(db, perDb);
  const known = perDb.get(table);
  if (known) return known;
  const columns = db.all(`PRAGMA table_info(${table})`).map((c) => String(c.name));
  perDb.set(table, columns);
  return columns;
};

/** One multi-row upsert per column set (rows of one table usually share one). */
const upsertAll = (db: LocalDb, table: TableName, rows: readonly StoredRow[]): void => {
  const columns = columnsOf(db, table);
  const groups = new Map<string, Record<string, SqlValue>[]>();
  for (const row of rows) {
    const values: Record<string, SqlValue> = { ...toSqlRow(row) };
    const names = columns.filter((c) => c in values).join(',');
    groups.set(names, [...(groups.get(names) ?? []), values]);
  }
  for (const [joined, group] of groups) {
    upsertRows(db, table, [primaryKeyOf(table)], joined.split(','), group);
  }
};

/** The current rows of `ids` by id, one statement per SQL_LIST_CHUNK ids; without them every row. */
export const readStoredRows = (
  db: LocalDb,
  table: TableName,
  ids?: readonly string[],
): ReadonlyMap<string, StoredRow> => {
  const key = primaryKeyOf(table);
  const select = `SELECT * FROM ${table}`;
  const rows =
    ids === undefined
      ? db.all(select)
      : chunked(ids).flatMap((piece) =>
          db.all(`${select} WHERE ${key} IN (${sqlList(piece)})`, piece),
        );
  return new Map(rows.map((row) => [String(row[key]), fromSqlRow(table, row)]));
};

/** One table's changes: read once, merged in order, written once (deletes, then upserts). */
const writeTable = (
  db: LocalDb,
  table: TableName,
  changes: readonly RowWrite[],
  at: string,
): void => {
  const ids = [...new Set(changes.map((c) => c.id))];
  const stored = readStoredRows(db, table, ids);
  const next = new Map<string, StoredRow | undefined>(stored);
  for (const change of changes) {
    next.set(change.id, mergeRowChange(next.get(change.id), change, at));
  }
  const gone = ids.filter((id) => next.get(id) === undefined && stored.has(id));
  for (const piece of chunked(gone)) {
    db.run(`DELETE FROM ${table} WHERE ${primaryKeyOf(table)} IN (${sqlList(piece)})`, piece);
  }
  const kept = ids.flatMap((id) => {
    const row = next.get(id);
    return row === undefined ? [] : [row];
  });
  if (kept.length > 0) upsertAll(db, table, kept);
};

/** Applies the changes in order inside one transaction; the rows say they were written at `at`. */
export const writeRowChanges = (db: LocalDb, changes: readonly RowWrite[], at: string): void => {
  const byTable = new Map<TableName, RowWrite[]>();
  for (const change of changes) {
    byTable.set(change.table, [...(byTable.get(change.table) ?? []), change]);
  }
  if (byTable.size === 0) return;
  db.transaction(() => {
    for (const [table, list] of byTable) writeTable(db, table, list, at);
  });
};
