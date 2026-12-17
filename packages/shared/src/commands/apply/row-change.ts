import type { TableName } from '../../model/table-name';
import type { TableRow } from './read-model';

// What an applier produces: row writes in camelCase row-schema shape. The phone's SQLite
// writer and the in-memory model consume this list; the envelope carries it as `changes`.

export const ROW_CHANGE_OP = { Upsert: 'upsert', Update: 'update', Delete: 'delete' } as const;

type ChangeOf<T extends TableName> =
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

/** One row write. `id` is the value of the table's key (TABLE_KEY). */
export type RowChange = { [T in TableName]: ChangeOf<T> }[TableName];
