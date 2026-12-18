import { z } from 'zod';

import type { TableName, TableOp } from '../../model/row-change-tables';
import { timestampSchema } from '../../model/row-fields';
import type { TableRow } from './read-model';

// What an applier produces: row writes in camelCase row-schema shape. The phone's SQLite
// writer and the in-memory model consume this list; the envelope carries it as `changes`.

export const ROW_CHANGE_OP = { Upsert: 'upsert', Update: 'update', Delete: 'delete' } as const;

const ROW_FIELDS = z.record(z.string(), z.unknown());
const writeShape = { table: z.string(), id: z.string(), clientTs: timestampSchema };

/**
 * A row write as it travels in an envelope's `changes`: the one owner of its keys and their JSON
 * types. The server's map of the wire keys is generated from it (supabase/schema/wire-fields.ts);
 * the typed writes below are mapped over its keys.
 */
export const rowChangeWireSchema = z.discriminatedUnion('op', [
  z.strictObject({ ...writeShape, op: z.literal(ROW_CHANGE_OP.Upsert), row: ROW_FIELDS }),
  z.strictObject({ ...writeShape, op: z.literal(ROW_CHANGE_OP.Update), patch: ROW_FIELDS }),
  z.strictObject({ ...writeShape, op: z.literal(ROW_CHANGE_OP.Delete) }),
]);
type WireWrite = z.infer<typeof rowChangeWireSchema>;

/** A wire write narrowed to one table: its rows and patches take the table's row type. */
type Typed<T extends TableName, W> = {
  readonly [K in keyof W]: K extends 'table'
    ? T
    : K extends 'row'
      ? TableRow[T]
      : K extends 'patch'
        ? Partial<TableRow[T]>
        : W[K];
};
type WriteOf<T extends TableName> = WireWrite extends infer W
  ? W extends WireWrite
    ? Typed<T, W>
    : never
  : never;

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
