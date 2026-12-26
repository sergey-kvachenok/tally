import {
  CATALOG_TABLES,
  type ColumnSpec,
  columnSpecsOf,
  ROW_SCHEMAS,
  snakeOf,
  TABLE_KEY,
  TABLE_NAMES,
  TABLE_UNIQUE,
  TABLE_UNIQUE_WHILE_NULL,
  type TableName,
} from '@tally/shared/model';
import type { z } from 'zod';

import { PHONE_META_TABLE, phoneMetaRowSchema } from '../phone-owner';
import { createIndexSql, createTableSql, type IndexSpec } from './ddl';

// Every table the phone keeps, with the columns its row schema gives it: whose its rows are, the
// user's tables (ROW_SCHEMAS) and the exercise catalog (CATALOG_TABLES).

export type LocalTableShape = { readonly name: string; readonly columns: readonly ColumnSpec[] };

export const LOCAL_TABLE_SHAPES: readonly LocalTableShape[] = [
  { name: PHONE_META_TABLE, columns: columnSpecsOf(phoneMetaRowSchema, 'key') },
  ...TABLE_NAMES.map((table) => ({
    name: table,
    columns: columnSpecsOf<z.ZodRawShape>(ROW_SCHEMAS[table], TABLE_KEY[table]),
  })),
  ...Object.entries(CATALOG_TABLES).map(([name, { schema, key }]) => ({
    name,
    columns: columnSpecsOf<z.ZodRawShape>(schema, ...key),
  })),
];

/** What only one row of the table holds: always, or while a column is null. */
const uniqueIndexesOf = (table: TableName): readonly IndexSpec[] => [
  ...TABLE_UNIQUE[table].map((fields) => {
    const columns = fields.map(snakeOf);
    return { name: [table, ...columns, 'key'].join('_'), table, columns, unique: true };
  }),
  ...TABLE_UNIQUE_WHILE_NULL[table].map(({ index: name, fields, whileNull }) => ({
    name,
    table,
    columns: fields.map(snakeOf),
    unique: true,
    whileNull: snakeOf(whileNull),
  })),
];

/** The phone's indexes: the unique ones of the user's tables. */
export const LOCAL_INDEXES: readonly IndexSpec[] = TABLE_NAMES.flatMap(uniqueIndexesOf);

/**
 * The statements that create the phone's tables and indexes from their row schemas: what
 * the generator writes into the committed migration (local-schema-module.ts).
 */
export const localSchemaStatements = (): readonly string[] => [
  ...LOCAL_TABLE_SHAPES.map((table) => createTableSql(table.name, table.columns)),
  ...LOCAL_INDEXES.map(createIndexSql),
];
