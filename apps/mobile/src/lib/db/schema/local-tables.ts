import { TABLE_KEY, TABLE_NAME } from '@tally/shared/model';

import { SYNC_META_TABLE, syncMetaRowSchema } from '../sync-meta';
import { ROW_SCHEMAS } from '../table-schemas';
import { type ColumnSpec, columnSpecsOf } from './column-spec';
import { createTableSql } from './ddl';
import { LOCAL_INDEXES, OUTBOX_TABLE, outboxRowSchema } from './local';

// Every table the phone keeps, with the columns its row schema gives it: the device-side keys,
// the command-written tables (table-schemas.ts) and the command outbox. Which tables the phone
// keeps is this registry's policy; their shapes are their row schemas'.

export type LocalTableShape = { readonly name: string; readonly columns: readonly ColumnSpec[] };

export const LOCAL_TABLE_SHAPES: readonly LocalTableShape[] = [
  { name: SYNC_META_TABLE, columns: columnSpecsOf(syncMetaRowSchema, 'key') },
  ...Object.values(TABLE_NAME).map((table) => ({
    name: table,
    columns: columnSpecsOf(ROW_SCHEMAS[table], TABLE_KEY[table]),
  })),
  { name: OUTBOX_TABLE, columns: columnSpecsOf(outboxRowSchema, 'commandId') },
];

/**
 * The statements that create the phone's tables and indexes from their row schemas: what
 * `pnpm db:generate` writes into the committed migration (local-schema-v1.generated.ts).
 */
export const localSchemaStatements = (): readonly string[] => [
  ...LOCAL_TABLE_SHAPES.map((table) => createTableSql(table.name, table.columns)),
  ...LOCAL_INDEXES,
];
