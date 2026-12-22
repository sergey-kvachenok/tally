import type { z } from 'zod';

import { snakeOf } from './column-case';
import { type Storage, storageOf } from './storage-of';

// Table shapes come from the Zod row schemas (their owner): a column per field, named by the one
// spelling rule (column-case.ts), stored as storage-of.ts reads the field.

export type ColumnSpec = Storage & {
  readonly name: string;
  readonly primaryKey: boolean;
};

/**
 * The columns of a row schema in field order. `key` names the primary key's fields where the
 * renderer declares the key from them (every table of the phone, the catalog's on the server);
 * without it no column is marked. A key is declared in field order, so one given in another order is
 * refused.
 */
export const columnSpecsOf = <S extends z.ZodRawShape>(
  schema: z.ZodObject<S>,
  ...key: readonly (keyof S & string)[]
): readonly ColumnSpec[] => {
  const fields = Object.entries(schema.shape);
  const inFieldOrder = fields.map(([field]) => field).filter((field) => key.includes(field));
  if (inFieldOrder.join() !== key.join()) {
    throw new TypeError(`The key ${key.join()} is not fields of its row schema in their order`);
  }
  return fields.map(([field, type]) => ({
    name: snakeOf(field),
    ...storageOf(type),
    primaryKey: key.includes(field),
  }));
};

/** Column name per field of a row schema: the queries of a table spell its columns from it. */
export const columnNamesOf = <S extends z.ZodRawShape>(
  schema: z.ZodObject<S>,
): { readonly [K in keyof S]: string } =>
  Object.fromEntries(Object.keys(schema.shape).map((field) => [field, snakeOf(field)])) as {
    readonly [K in keyof S]: string;
  };
