import { mergeRowChange, type RowWrite, type StoredRow } from '@tally/shared/commands';
import { type TableName, TABLE_NAMES } from '@tally/shared/model';

import type { LocalDb, SqlValue } from './local-db';
import { fromSqlRow, toSqlRow } from './row-mapper';
import { chunked, sqlList } from './sql-list';
import { primaryKeyOf } from './table-schemas';
import { upsertRows } from './upsert-rows';

// Writes RowWrite[] (a command's changes, or the rows of a start) with the shared rule
// (mergeRowChange): per table one read of the current rows, merge in order, one delete and one upsert.
// Every delete goes before every other write, the children before their parents, and a row that is there
// before a new one, so what only one row holds is free when the next one takes it. One transaction for
// the whole list; never a statement per row.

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

/** What the changes make of one table. */
type TableWrites = {
  readonly table: TableName;
  /** The keys of the stored rows that go. */
  readonly gone: readonly string[];
  /** The whole rows to write: those that are stored already, then the new ones. */
  readonly kept: readonly StoredRow[];
};

/** One table's changes merged in order over its stored rows, which are read once. */
const writesOf = (db: LocalDb, table: TableName, changes: readonly RowWrite[]): TableWrites => {
  const ids = [...new Set(changes.map((c) => c.id))];
  const stored = readStoredRows(db, table, ids);
  const next = new Map<string, StoredRow | undefined>(stored);
  for (const change of changes) {
    next.set(change.id, mergeRowChange(next.get(change.id), change));
  }
  const rowsOf = (some: readonly string[]): readonly StoredRow[] =>
    some.flatMap((id) => {
      const row = next.get(id);
      return row === undefined ? [] : [row];
    });
  return {
    table,
    gone: ids.filter((id) => next.get(id) === undefined && stored.has(id)),
    kept: [
      ...rowsOf(ids.filter((id) => stored.has(id))),
      ...rowsOf(ids.filter((id) => !stored.has(id))),
    ],
  };
};

const deleteAll = (db: LocalDb, { table, gone }: TableWrites): void => {
  for (const piece of chunked(gone)) {
    db.run(`DELETE FROM ${table} WHERE ${primaryKeyOf(table)} IN (${sqlList(piece)})`, piece);
  }
};

/** Applies the changes in order inside one transaction. */
export const writeRowChanges = (db: LocalDb, changes: readonly RowWrite[]): void => {
  if (changes.length === 0) return;
  db.transaction(() => {
    // TABLE_NAMES has a parent before its children.
    const writes = TABLE_NAMES.flatMap((table) => {
      const list = changes.filter((change) => change.table === table);
      return list.length === 0 ? [] : [writesOf(db, table, list)];
    });
    for (const write of [...writes].reverse()) deleteAll(db, write);
    for (const { table, kept } of writes) if (kept.length > 0) upsertAll(db, table, kept);
  });
};
