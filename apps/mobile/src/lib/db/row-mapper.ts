import type { StoredRow } from '@tally/shared/commands';
import {
  camelOf,
  ROW_SCHEMAS,
  snakeOf,
  STORAGE_KIND,
  storageOf,
  type TableName,
} from '@tally/shared/model';
import type { z } from 'zod';

import type { SqlRow, SqlValue } from './local-db';

// The one place rows change shape: camelCase row-schema objects (appliers, store) <->
// snake_case SQLite rows with INTEGER 0/1 booleans.

const isBooleanField = (field: z.ZodType): boolean =>
  storageOf(field).kind === STORAGE_KIND.Boolean;

const booleanKeysCache = new WeakMap<z.ZodObject, ReadonlySet<string>>();

/** camelCase keys the row schema declares boolean (stored as INTEGER 0/1). */
const booleanKeysOf = (schema: z.ZodObject): ReadonlySet<string> => {
  const cached = booleanKeysCache.get(schema);
  if (cached) return cached;
  const shape: Readonly<Record<string, z.ZodType>> = schema.shape;
  const fields = Object.entries(shape);
  const keys = new Set(fields.filter(([, field]) => isBooleanField(field)).map(([key]) => key));
  booleanKeysCache.set(schema, keys);
  return keys;
};

/** A row read with the field names of `schema`, its booleans restored. */
export const withBooleans = (schema: z.ZodObject, row: SqlRow): StoredRow => {
  const booleans = booleanKeysOf(schema);
  return Object.fromEntries(
    Object.entries(row).map(([key, value]) => [
      key,
      booleans.has(key) && value !== null ? value === 1 : value,
    ]),
  );
};

const toSqlValue = (value: unknown): SqlValue => {
  if (value === null || value === undefined) return null;
  if (typeof value === 'boolean') return value ? 1 : 0;
  if (typeof value === 'number' || typeof value === 'string') return value;
  // Rows are flat by schema; anything else is a contract break, refused loudly.
  throw new TypeError(`Row value of type ${typeof value} cannot be stored in SQLite`);
};

/** camelCase row → snake_case SQLite values. */
export const toSqlRow = (row: StoredRow): Readonly<Record<string, SqlValue>> =>
  Object.fromEntries(Object.entries(row).map(([key, value]) => [snakeOf(key), toSqlValue(value)]));

/** snake_case SQLite row → camelCase row with booleans restored from the table's schema. */
export const fromSqlRow = (table: TableName, row: SqlRow): StoredRow =>
  withBooleans(
    ROW_SCHEMAS[table],
    Object.fromEntries(Object.entries(row).map(([column, value]) => [camelOf(column), value])),
  );
