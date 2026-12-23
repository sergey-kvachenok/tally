import {
  CATALOG_CHILDREN,
  CATALOG_TABLE,
  CATALOG_TABLES,
  type ColumnSpec,
  columnSpecsOf,
  ROW_RULES,
  ROW_SCHEMAS,
  rowCreatedShape,
  type RowRule,
  snakeOf,
} from '@tally/shared/table-shape';
import type { z } from 'zod';

import type { TableExtras } from './postgres-ddl';

// The server tables whose shape is generated. Every synced table: its stored row schema (ROW_SCHEMAS)
// plus the server's creation time; which tables these are, and their names, are the row-schema
// registry's, so the DDL is rendered without the allowlist; the key is the migration's. The tables
// of the exercise catalog: their row schemas and keys (CATALOG_TABLES), and the reference to the
// exercise of those whose rows belong to one (CATALOG_CHILDREN).

/** The row schema of each synced table on the server, under the table's name. */
export const SERVER_ROW_SCHEMAS = Object.entries(ROW_SCHEMAS).map(([name, schema]) => ({
  name,
  schema: schema.extend(rowCreatedShape),
}));

export type ServerTableShape = TableExtras & {
  readonly name: string;
  readonly columns: readonly ColumnSpec[];
};

const EXERCISES = CATALOG_TABLE.Exercises;
/** The reference to the exercise of each catalog table whose rows belong to one. */
const exerciseOf = (name: string): Pick<ServerTableShape, 'parent'> => {
  const child = CATALOG_CHILDREN.find(({ table }) => table === name);
  if (child === undefined) return {};
  const [key] = CATALOG_TABLES[EXERCISES].key;
  return { parent: { column: child.slugColumn, table: EXERCISES, key: snakeOf(key) } };
};

const RULES: Readonly<Record<string, readonly RowRule[] | undefined>> = ROW_RULES;

export const SERVER_TABLE_SHAPES: readonly ServerTableShape[] = [
  ...SERVER_ROW_SCHEMAS.map(({ name, schema }) => ({
    name,
    columns: columnSpecsOf<z.ZodRawShape>(schema),
    rules: RULES[name] ?? [],
  })),
  ...Object.entries(CATALOG_TABLES).map(([name, { schema, key }]) => ({
    name,
    columns: columnSpecsOf<z.ZodRawShape>(schema, ...key),
    ...exerciseOf(name),
  })),
];
