import {
  CATALOG_TABLES,
  type ColumnSpec,
  columnSpecsOf,
  ROW_SCHEMAS,
  snakeOf,
  TABLE_KEY,
  TABLE_NAME,
  TABLE_UNIQUE,
  TABLE_UNIQUE_WHILE_NULL,
  type TableName,
} from '@tally/shared/model';
import type { z } from 'zod';

import { SYNC_META_TABLE, syncMetaRowSchema } from '../sync-meta';
import { createIndexSql, createTableSql, type IndexSpec } from './ddl';
import { OUTBOX_ORDER_INDEX, OUTBOX_TABLE, outboxRowSchema } from './local';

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
  TABLE_NAME.OwnGroups,
  TABLE_NAME.GroupPlaces,
  TABLE_NAME.ArchivedGroups,
  TABLE_NAME.Exercises,
  TABLE_NAME.ExerciseSets,
  TABLE_NAME.ExerciseEdits,
  TABLE_NAME.ExerciseEditSets,
  TABLE_NAME.ArchivedExercises,
  TABLE_NAME.Workouts,
  TABLE_NAME.WorkoutExercises,
  TABLE_NAME.WorkoutSets,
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

/** What the server keeps unique in a synced table besides its key, the phone does too. */
const uniqueIndexesOf = (table: TableName): readonly IndexSpec[] => {
  const uniques: readonly (readonly string[])[] = TABLE_UNIQUE[table];
  return uniques.map((fields) => {
    const columns = fields.map(snakeOf);
    return { name: [table, ...columns, 'key'].join('_'), table, columns, unique: true };
  });
};

type PartialUnique = {
  readonly index: string;
  readonly fields: readonly string[];
  readonly whileNull: string;
};

/** The same of what it keeps unique only while a column is null, under the name of its index. */
const partialIndexesOf = (table: TableName): readonly IndexSpec[] => {
  const uniques: readonly PartialUnique[] = TABLE_UNIQUE_WHILE_NULL[table];
  return uniques.map(({ index: name, fields, whileNull }) => ({
    name,
    table,
    columns: fields.map(snakeOf),
    unique: true,
    whileNull: snakeOf(whileNull),
  }));
};

/** The phone's indexes: the outbox's own, and those the server's unique constraints and indexes give. */
export const LOCAL_INDEXES: readonly IndexSpec[] = [
  ...PHONE_SYNCED_TABLES.flatMap((table) => [
    ...uniqueIndexesOf(table),
    ...partialIndexesOf(table),
  ]),
  OUTBOX_ORDER_INDEX,
];

/**
 * The statements that create the phone's tables and indexes from their row schemas: what
 * the generator writes into the committed migration (local-schema-module.ts).
 */
export const localSchemaStatements = (): readonly string[] => [
  ...LOCAL_TABLE_SHAPES.map((table) => createTableSql(table.name, table.columns)),
  ...LOCAL_INDEXES.map(createIndexSql),
];
