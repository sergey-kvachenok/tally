import {
  CATALOG_TABLES,
  type ColumnSpec,
  columnSpecsOf,
  ROW_SCHEMAS,
  snakeOf,
  TABLE_KEY,
  TABLE_NAMES,
  TABLE_UNIQUE,
  TABLE_ONE_WHILE_NULL,
  type TableName,
} from '@tally/shared/model';
import type { z } from 'zod';

import { createIndexSql, createTableSql, type IndexSpec } from './ddl';

// Every table the phone keeps, with the columns its row schema gives it: the user's
// tables (ROW_SCHEMAS) and the exercise catalog (CATALOG_TABLES).

export type LocalTableShape = { readonly name: string; readonly columns: readonly ColumnSpec[] };

export const LOCAL_TABLE_SHAPES: readonly LocalTableShape[] = [
  ...TABLE_NAMES.map((table) => ({
    name: table,
    columns: columnSpecsOf<z.ZodRawShape>(ROW_SCHEMAS[table], TABLE_KEY[table]),
  })),
  ...Object.entries(CATALOG_TABLES).map(([name, { schema, key }]) => ({
    name,
    columns: columnSpecsOf<z.ZodRawShape>(schema, ...key),
  })),
];

/** The index that lets one row of the table have a column empty, when there is such a rule. */
const oneRowIndexOf = (table: TableName): readonly IndexSpec[] => {
  const rule = TABLE_ONE_WHILE_NULL[table];
  return rule === null
    ? []
    : [{ name: rule.index, table, columns: [], unique: true, whileNull: snakeOf(rule.whileNull) }];
};

/** What only one row of the table holds: always, or while a column is null. */
const uniqueIndexesOf = (table: TableName): readonly IndexSpec[] => [
  ...TABLE_UNIQUE[table].map((fields) => {
    const columns = fields.map(snakeOf);
    return { name: [table, ...columns, 'key'].join('_'), table, columns, unique: true };
  }),
  ...oneRowIndexOf(table),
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
