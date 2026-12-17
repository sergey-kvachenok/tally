import {
  type ColumnSpec,
  columnSpecsOf,
  ROW_SCHEMAS,
  rowCreatedShape,
} from '@tally/shared/table-shape';

// The server table of every synced table: its stored row schema (ROW_SCHEMAS) plus the server's
// creation time. Which tables these are, and their names, are the row-schema registry's, so the
// DDL is rendered without the allowlist; the key is the migration's.

export type ServerTableShape = {
  readonly name: string;
  readonly columns: readonly ColumnSpec[];
};

export const SERVER_TABLE_SHAPES: readonly ServerTableShape[] = Object.entries(ROW_SCHEMAS).map(
  ([name, schema]) => ({ name, columns: columnSpecsOf(schema.extend(rowCreatedShape)) }),
);
