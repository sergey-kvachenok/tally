import {
  CATALOG_TABLES,
  type ColumnSpec,
  columnSpecsOf,
  ROW_SCHEMAS,
  rowCreatedShape,
} from '@tally/shared/table-shape';
import type { z } from 'zod';

// The server tables whose shape is generated. Every synced table: its stored row schema (ROW_SCHEMAS)
// plus the server's creation time; which tables these are, and their names, are the row-schema
// registry's, so the DDL is rendered without the allowlist; the key is the migration's. The tables
// of the exercise catalog: their row schemas and keys (CATALOG_TABLES).

/** The row schema of each synced table on the server, under the table's name. */
export const SERVER_ROW_SCHEMAS = Object.entries(ROW_SCHEMAS).map(([name, schema]) => ({
  name,
  schema: schema.extend(rowCreatedShape),
}));

export type ServerTableShape = {
  readonly name: string;
  readonly columns: readonly ColumnSpec[];
};

export const SERVER_TABLE_SHAPES: readonly ServerTableShape[] = [
  ...SERVER_ROW_SCHEMAS.map(({ name, schema }) => ({ name, columns: columnSpecsOf(schema) })),
  ...Object.entries(CATALOG_TABLES).map(([name, { schema, key }]) => ({
    name,
    columns: columnSpecsOf<z.ZodRawShape>(schema, ...key),
  })),
];
