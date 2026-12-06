import type { StoredRow } from '@tally/shared/commands';
import type { TableName } from '@tally/shared/model';
import type { z } from 'zod';

import type { SqlRow, SqlValue } from './local-db';
import { ROW_SCHEMAS } from './table-schemas';

// The one place rows change shape: camelCase row-schema objects (appliers, store, server
// JSON after camelizing) <-> snake_case SQLite rows with INTEGER 0/1 booleans.

export const snakeOf = (key: string): string => key.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`);
export const camelOf = (column: string): string =>
  column.replace(/_([a-z0-9])/g, (_whole, c: string) => c.toUpperCase());

const isBooleanField = (field: z.ZodType): boolean => {
  const def = field.def;
  if (def.type === 'boolean') return true;
  return 'innerType' in def && isBooleanField(def.innerType as z.ZodType);
};

const booleanKeysCache = new Map<TableName, ReadonlySet<string>>();

/** camelCase keys the row schema declares boolean (stored as INTEGER 0/1). */
const booleanKeysOf = (table: TableName): ReadonlySet<string> => {
  const cached = booleanKeysCache.get(table);
  if (cached) return cached;
  const shape: Readonly<Record<string, z.ZodType>> = ROW_SCHEMAS[table].shape;
  const fields = Object.entries(shape);
  const keys = new Set(fields.filter(([, field]) => isBooleanField(field)).map(([key]) => key));
  booleanKeysCache.set(table, keys);
  return keys;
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
export const fromSqlRow = (table: TableName, row: SqlRow): StoredRow => {
  const booleans = booleanKeysOf(table);
  return Object.fromEntries(
    Object.entries(row).map(([column, value]) => {
      const key = camelOf(column);
      return [key, booleans.has(key) && value !== null ? value === 1 : value];
    }),
  );
};

/** snake_case JSON (PostgREST, Realtime) → camelCase keys; values are already JSON-typed. */
export const camelizeRecord = (record: Readonly<Record<string, unknown>>): StoredRow =>
  Object.fromEntries(Object.entries(record).map(([column, value]) => [camelOf(column), value]));
