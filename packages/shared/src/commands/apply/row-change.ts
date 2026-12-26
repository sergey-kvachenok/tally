import type { TableName, TableOp } from '../../model/row-change-tables';
import { ROW_CHANGE_OP } from '../../model/table-shape/table-facts';
import type { TableRow } from './read-model';

// What an applier produces: row writes in camelCase row-schema shape. The phone's SQLite
// writer and the in-memory model consume this list.

export { ROW_CHANGE_OP };

/** One write of one row; `id` is the value of the table's key (TABLE_KEY). */
type WriteOf<T extends TableName> = { readonly table: T; readonly id: string } & (
  | { readonly op: typeof ROW_CHANGE_OP.Upsert; readonly row: TableRow[T] }
  | { readonly op: typeof ROW_CHANGE_OP.Update; readonly patch: Partial<TableRow[T]> }
  | { readonly op: typeof ROW_CHANGE_OP.Delete }
);

/**
 * One row write a store applies (mergeRowChange): any operation on any table. The phone's own
 * writers and tests use it; a command gives only a RowChange.
 */
export type RowWrite = { [T in TableName]: WriteOf<T> }[TableName];

/** One row write of a command: an operation its table takes (TABLE_OPS). */
export type RowChange = {
  [T in TableName]: Extract<WriteOf<T>, { readonly op: TableOp<T> }>;
}[TableName];
