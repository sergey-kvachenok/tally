import {
  camelOf,
  columnSpecsOf,
  ROW_CREATED_FIELD,
  ROW_SCHEMAS,
  snakeOf,
  STORAGE_KIND,
  TABLE_KEY,
  type TableName,
} from '@tally/shared/model';

import type { z } from 'zod';

import { type Row, type SchemaDb, tableOf } from './harness';

// The server's rows in the form the phone writes them, for a comparison: camelCase keys, numbers
// as numbers, instants in the phone's text form.

const instantsOf = (table: TableName): ReadonlySet<string> =>
  new Set([
    ...columnSpecsOf<z.ZodRawShape>(ROW_SCHEMAS[table], TABLE_KEY[table])
      .filter(({ kind }) => kind === STORAGE_KIND.Timestamp)
      .map(({ name }) => camelOf(name)),
    ROW_CREATED_FIELD,
  ]);

/** Every row of a table, in key order. */
export const storedRows = async (db: SchemaDb, table: TableName): Promise<readonly Row[]> => {
  const rows = await db.admin(
    `select to_jsonb(t) as row from ${tableOf(table)} t order by ${snakeOf(TABLE_KEY[table])}`,
  );
  const instants = instantsOf(table);
  return rows.map(({ row }) =>
    Object.fromEntries(
      Object.entries(row as Row).map(([column, value]) => {
        const field = camelOf(column);
        return [
          field,
          instants.has(field) && typeof value === 'string' ? new Date(value).toISOString() : value,
        ];
      }),
    ),
  );
};
