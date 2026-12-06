import type { TableName } from '../../model/table-name';
import type { TableRow } from './read-model';

// What an applier produces: row writes in camelCase row-schema shape. The phone's SQLite
// writer, the in-memory model and the server convergence suite all consume this list.

export const ROW_CHANGE_OP = { Upsert: 'upsert', Update: 'update', Delete: 'delete' } as const;
export type RowChangeOp = (typeof ROW_CHANGE_OP)[keyof typeof ROW_CHANGE_OP];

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

/** One row write. `id` is the primary key (user_settings: the user id). */
export type RowChange = { [T in TableName]: ChangeOf<T> }[TableName];
