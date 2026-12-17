import type { TableName, TableOp } from '../../model/row-change-tables';
import type { TableRow } from './read-model';

// What an applier produces: row writes in camelCase row-schema shape. The phone's SQLite
// writer and the in-memory model consume this list; the envelope carries it as `changes`.

export const ROW_CHANGE_OP = { Upsert: 'upsert', Update: 'update', Delete: 'delete' } as const;

type WriteOf<T extends TableName> =
  | {
      readonly table: T;
      readonly op: typeof ROW_CHANGE_OP.Upsert;
      readonly id: string;
      readonly row: TableRow[T];
      readonly clientTs: string;
    }
  | {
      readonly table: T;
      readonly op: typeof ROW_CHANGE_OP.Update;
      readonly id: string;
      readonly patch: Partial<TableRow[T]>;
      readonly clientTs: string;
    }
  | {
      readonly table: T;
      readonly op: typeof ROW_CHANGE_OP.Delete;
      readonly id: string;
      readonly clientTs: string;
    };

/**
 * One row write a store applies with the last-write-wins rule (mergeRowChange): any operation
 * on any table. The phone's own writers and tests use it; a command sends only a RowChange.
 */
export type RowWrite = { [T in TableName]: WriteOf<T> }[TableName];

/**
 * One row write a command may send: an operation the server's allowlist accepts for its table
 * (TABLE_OPS). `id` is the value of the table's key (TABLE_KEY).
 */
export type RowChange = {
  [T in TableName]: Extract<WriteOf<T>, { readonly op: TableOp<T> }>;
}[TableName];
