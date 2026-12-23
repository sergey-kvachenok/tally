import {
  CATALOG_TABLES,
  type ColumnSpec,
  columnSpecsOf,
  ROW_SCHEMAS,
  TABLE_KEY,
  TABLE_NAME,
  type TableName,
} from '@tally/shared/model';
import type { z } from 'zod';

import { SYNC_META_TABLE, syncMetaRowSchema } from '../sync-meta';
import { createIndexSql, createTableSql } from './ddl';
import { LOCAL_INDEXES, OUTBOX_TABLE, outboxRowSchema } from './local';

// Every table the phone keeps, with the columns its row schema gives it: the device-side keys,
// the command-written tables (ROW_SCHEMAS), the exercise catalog (CATALOG_TABLES) and the command
// outbox. Which tables the phone
// keeps is this registry's policy; their shapes are their row schemas'.

export type LocalTableShape = { readonly name: string; readonly columns: readonly ColumnSpec[] };

/**
 * The command-written tables the phone keeps (decisions/offline.md, "What the phone keeps"): a
 * policy of its own, apart from the tables commands may write (TABLE_NAME).
 */
export const PHONE_SYNCED_TABLES = [
  TABLE_NAME.UserSettings,
  TABLE_NAME.Exercises,
  TABLE_NAME.ExerciseSets,
  TABLE_NAME.ExerciseEdits,
  TABLE_NAME.ExerciseEditSets,
] as const satisfies readonly TableName[];

export const LOCAL_TABLE_SHAPES: readonly LocalTableShape[] = [
  { name: SYNC_META_TABLE, columns: columnSpecsOf(syncMetaRowSchema, 'key') },
  ...PHONE_SYNCED_TABLES.map((table) => ({
    name: table,
    columns: columnSpecsOf<z.ZodRawShape>(ROW_SCHEMAS[table], TABLE_KEY[table]),
  })),
  ...Object.entries(CATALOG_TABLES).map(([name, { schema, key }]) => ({
    name,
    columns: columnSpecsOf<z.ZodRawShape>(schema, ...key),
  })),
  { name: OUTBOX_TABLE, columns: columnSpecsOf(outboxRowSchema, 'commandId') },
];

/**
 * The statements that create the phone's tables and indexes from their row schemas: what
 * the generator writes into the committed migration (local-schema-module.ts).
 */
export const localSchemaStatements = (): readonly string[] => [
  ...LOCAL_TABLE_SHAPES.map((table) => createTableSql(table.name, table.columns)),
  ...LOCAL_INDEXES.map(createIndexSql),
];
