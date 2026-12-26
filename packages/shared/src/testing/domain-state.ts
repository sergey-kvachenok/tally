import type { StoredRow } from '../commands/apply/merge-row-change';
import { TABLE_KEY, TABLE_NAME, type TableName } from '../model/row-change-tables';

// "Same state" in tests: every table's rows in primary-key order.

/** Every table's rows in key order: what "same state" means in tests. */
export type DomainState = Readonly<Record<TableName, readonly StoredRow[]>>;

/** Rows per table as read, in any order. */
type DomainRows = Readonly<Partial<Record<TableName, readonly StoredRow[]>>>;

/** Primary key of a row. */
export const rowKeyOf = (table: TableName, row: StoredRow): string => String(row[TABLE_KEY[table]]);

export const projectDomainState = (rows: DomainRows): DomainState => {
  const state: Partial<Record<TableName, readonly StoredRow[]>> = {};
  for (const table of Object.values(TABLE_NAME)) {
    state[table] = [...(rows[table] ?? [])].sort((a, b) =>
      rowKeyOf(table, a).localeCompare(rowKeyOf(table, b)),
    );
  }
  return state as DomainState;
};
