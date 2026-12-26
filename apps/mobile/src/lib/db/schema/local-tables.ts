import {
  CATALOG_CHILDREN,
  CATALOG_TABLE,
  CATALOG_TABLES,
  type CatalogTableName,
  columnSpecsOf,
  ON_DELETE,
  type Reference,
  ROW_RULES,
  ROW_SCHEMAS,
  snakeOf,
  TABLE_FOUND_BY,
  TABLE_KEY,
  TABLE_NAMES,
  TABLE_ONE_WHILE,
  TABLE_REFERENCES,
  TABLE_UNIQUE,
  type TableName,
} from '@tally/shared/model';
import type { z } from 'zod';

import {
  createIndexSql,
  createTableSql,
  type IndexSpec,
  type ReferenceSpec,
  type TableSpec,
} from './ddl';

// Every table the phone keeps, with the columns, the checks and the references its row schema gives it:
// the user's tables (ROW_SCHEMAS) and the exercise catalog (CATALOG_TABLES).

const CATALOG_KEY = snakeOf(CATALOG_TABLES[CATALOG_TABLE.Exercises].key[0]);

const keyColumnOf = (table: TableName | CatalogTableName): string =>
  table in TABLE_KEY ? snakeOf(TABLE_KEY[table as TableName]) : CATALOG_KEY;

const referenceSpecOf = ({ field, to, onDelete }: Reference): ReferenceSpec => ({
  column: snakeOf(field),
  toTable: to,
  toColumn: keyColumnOf(to),
  cascades: onDelete === ON_DELETE.Cascade,
});

/** A name or a synonym belongs to its exercise. */
const catalogReferencesOf = (name: string): readonly ReferenceSpec[] =>
  CATALOG_CHILDREN.filter(({ table }) => table === name).map(({ slugColumn }) => ({
    column: slugColumn,
    toTable: CATALOG_TABLE.Exercises,
    toColumn: CATALOG_KEY,
    cascades: true,
  }));

export const LOCAL_TABLES: readonly TableSpec[] = [
  ...Object.entries(CATALOG_TABLES).map(([name, { schema, key }]) => ({
    name,
    columns: columnSpecsOf<z.ZodRawShape>(schema, ...key),
    rules: [],
    references: catalogReferencesOf(name),
  })),
  ...TABLE_NAMES.map((table) => ({
    name: table,
    columns: columnSpecsOf<z.ZodRawShape>(ROW_SCHEMAS[table], TABLE_KEY[table]),
    rules: ROW_RULES[table] ?? [],
    references: TABLE_REFERENCES[table].map(referenceSpecOf),
  })),
];

/** The index that lets one row of the table hold a value, when there is such a rule. */
const oneRowIndexOf = (table: TableName): readonly IndexSpec[] => {
  const rule = TABLE_ONE_WHILE[table];
  if (rule === null) return [];
  const where = { column: snakeOf(rule.field), is: rule.is };
  return [{ name: rule.index, table, columns: [], unique: true, where }];
};

/** What only one row of the table holds: always, or while a column holds a value. */
const uniqueIndexesOf = (table: TableName): readonly IndexSpec[] => [
  ...TABLE_UNIQUE[table].map((fields) => {
    const columns = fields.map(snakeOf);
    return { name: [table, ...columns, 'key'].join('_'), table, columns, unique: true };
  }),
  ...oneRowIndexOf(table),
];

/** What the rows of the table are found by. */
const searchIndexesOf = (table: TableName): readonly IndexSpec[] =>
  TABLE_FOUND_BY[table].map(snakeOf).map((column) => ({
    name: `${table}_${column}_idx`,
    table,
    columns: [column],
    unique: false,
  }));

/** The phone's indexes: those of the user's tables. */
export const LOCAL_INDEXES: readonly IndexSpec[] = TABLE_NAMES.flatMap((table) => [
  ...uniqueIndexesOf(table),
  ...searchIndexesOf(table),
]);

/**
 * The statements that create the phone's tables and indexes from their row schemas: what
 * the generator writes into the committed migration (local-schema-module.ts).
 */
export const localSchemaStatements = (): readonly string[] => [
  ...LOCAL_TABLES.map(createTableSql),
  ...LOCAL_INDEXES.map(createIndexSql),
];
