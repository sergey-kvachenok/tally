import { mergeRowChange, type RowChange, type StoredRow } from '@tally/shared/commands';
import type { TableName } from '@tally/shared/model';

import type { LocalDb, SqlValue } from './local-db';
import { fromSqlRow, toSqlRow } from './row-mapper';
import { chunked, sqlList, sqlTuples } from './sql-list';
import { primaryKeyOf, SERVER_ONLY_TABLES } from './table-schemas';

// Writes RowChange[] into the mirror with the shared last-write-wins rule (mergeRowChange):
// per table one read of the current rows, merge in order, one delete and one upsert. One
// transaction for the whole list; never a statement per row.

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

/** Rows per INSERT (SQLite allows 32766 parameters; tables have under 40 columns). */
const UPSERT_CHUNK = 500;

/** One multi-row upsert per column set (rows of one table usually share one). */
type Upsert = { readonly row: StoredRow; readonly clientTs: string };

const upsertAll = (db: LocalDb, table: TableName, rows: readonly Upsert[]): void => {
  const columns = columnsOf(db, table);
  const groups = new Map<string, Record<string, SqlValue>[]>();
  for (const { row, clientTs } of rows) {
    const values: Record<string, SqlValue> = { ...toSqlRow(row) };
    for (const clock of LOCAL_CLOCK_COLUMNS) {
      if (columns.includes(clock) && values[clock] == null) values[clock] = clientTs;
    }
    const names = columns.filter((c) => c in values).join(',');
    groups.set(names, [...(groups.get(names) ?? []), values]);
  }
  const key = primaryKeyOf(table);
  for (const [joined, group] of groups) {
    const names = joined.split(',');
    const updates = names.filter((c) => c !== key).map((c) => `${c} = excluded.${c}`);
    for (const chunk of chunked(group, UPSERT_CHUNK)) {
      // ON CONFLICT DO UPDATE, never REPLACE: REPLACE deletes first and would cascade.
      db.run(
        `INSERT INTO ${table} (${names.join(', ')}) VALUES ${sqlTuples(chunk.length, names.length)}
         ON CONFLICT (${key}) DO UPDATE SET ${updates.join(', ')}`,
        chunk.flatMap((values) => names.map((c) => values[c] ?? null)),
      );
    }
  }
};

/** The current rows of `ids` by id, one statement per SQL_LIST_CHUNK ids. */
export const readStoredRows = (
  db: LocalDb,
  table: TableName,
  ids: readonly string[],
): ReadonlyMap<string, StoredRow> => {
  const key = primaryKeyOf(table);
  const rows = chunked(ids).flatMap((piece) =>
    db.all(`SELECT * FROM ${table} WHERE ${key} IN (${sqlList(piece)})`, piece),
  );
  return new Map(rows.map((row) => [String(row[key]), fromSqlRow(table, row)]));
};

/** One table's changes: read once, merged in order, written once (deletes, then upserts). */
const writeTable = (db: LocalDb, table: TableName, changes: readonly RowChange[]): void => {
  const ids = [...new Set(changes.map((c) => c.id))];
  const stored = readStoredRows(db, table, ids);
  const next = new Map<string, StoredRow | undefined>(stored);
  const lastTs = new Map<string, string>();
  for (const change of changes) {
    next.set(change.id, mergeRowChange(next.get(change.id), change));
    lastTs.set(change.id, change.clientTs);
  }
  const gone = ids.filter((id) => next.get(id) === undefined && stored.has(id));
  for (const piece of chunked(gone)) {
    db.run(`DELETE FROM ${table} WHERE ${primaryKeyOf(table)} IN (${sqlList(piece)})`, piece);
  }
  const kept = ids.flatMap((id) => {
    const row = next.get(id);
    return row === undefined ? [] : [{ row, clientTs: lastTs.get(id) ?? '' }];
  });
  if (kept.length > 0) upsertAll(db, table, kept);
};

/** Applies the changes in order inside one transaction; server-only tables are skipped. */
export const writeRowChanges = (db: LocalDb, changes: readonly RowChange[]): void => {
  const byTable = new Map<TableName, RowChange[]>();
  for (const change of changes) {
    if (SERVER_ONLY_TABLES.has(change.table)) continue;
    byTable.set(change.table, [...(byTable.get(change.table) ?? []), change]);
  }
  if (byTable.size === 0) return;
  db.transaction(() => {
    for (const [table, list] of byTable) writeTable(db, table, list);
  });
};
