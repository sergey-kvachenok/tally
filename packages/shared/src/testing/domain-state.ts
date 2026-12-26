import type { StoredRow } from '../commands/apply/merge-row-change';
import { ROW_CLOCK_FIELDS } from '../model/row-fields';
import { TABLE_KEY, TABLE_NAME, type TableName } from '../model/row-change-tables';

// "Same state" in tests: every table's rows without clocks, in primary-key order.

/** Every table's rows without clocks, in key order: what "same state" means in tests. */
export type DomainState = Readonly<Record<TableName, readonly StoredRow[]>>;

/** Rows per table as read, in any order and with clocks. */
type DomainRows = Readonly<Partial<Record<TableName, readonly StoredRow[]>>>;

const CLOCK_FIELDS: readonly string[] = ROW_CLOCK_FIELDS;

/** Primary key of a row. */
export const rowKeyOf = (table: TableName, row: StoredRow): string => String(row[TABLE_KEY[table]]);

const projectRow = (row: StoredRow): StoredRow =>
  Object.fromEntries(Object.entries(row).filter(([key]) => !CLOCK_FIELDS.includes(key)));

/**
 * Inverse round trips are equal field for field except the clocks: clientTs / updatedAt move
 * forward by design (last write wins), so comparing them would forbid a correct undo.
 */
export const projectDomainState = (rows: DomainRows): DomainState => {
  const state: Partial<Record<TableName, readonly StoredRow[]>> = {};
  for (const table of Object.values(TABLE_NAME)) {
    state[table] = [...(rows[table] ?? [])]
      .sort((a, b) => rowKeyOf(table, a).localeCompare(rowKeyOf(table, b)))
      .map(projectRow);
  }
  return state as DomainState;
};
