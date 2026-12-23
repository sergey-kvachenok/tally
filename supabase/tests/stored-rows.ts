import {
  camelOf,
  ROW_CLOCK_FIELDS,
  ROW_CREATED_FIELD,
  snakeOf,
  TABLE_KEY,
  type TableName,
} from '@tally/shared/model';

import { type Row, type SchemaDb, tableOf } from './harness';

// The server's rows in the form the phone writes them, for a comparison: camelCase keys, numbers
// as numbers, instants in the phone's text form.

const INSTANTS: ReadonlySet<string> = new Set([...ROW_CLOCK_FIELDS, ROW_CREATED_FIELD]);

/** Every row of a table, in key order. */
export const storedRows = async (db: SchemaDb, table: TableName): Promise<readonly Row[]> => {
  const rows = await db.admin(
    `select to_jsonb(t) as row from ${tableOf(table)} t order by ${snakeOf(TABLE_KEY[table])}`,
  );
  return rows.map(({ row }) =>
    Object.fromEntries(
      Object.entries(row as Row).map(([column, value]) => {
        const field = camelOf(column);
        return [field, INSTANTS.has(field) ? new Date(String(value)).toISOString() : value];
      }),
    ),
  );
};
