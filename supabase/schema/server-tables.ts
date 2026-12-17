import {
  type ColumnSpec,
  columnSpecsOf,
  ROW_SCHEMAS,
  rowCreatedShape,
  TABLE_NAME,
  type TableName,
} from '@tally/shared/model';

// The server table of every command-written table: its stored row schema (ROW_SCHEMAS) plus the
// server's creation time. Which tables these are is the row-schema registry's; the key is the
// migration's (decisions/deliberate-twins.md, Removal, "Row-change allowlist").

export type ServerTableShape = {
  readonly name: TableName;
  readonly columns: readonly ColumnSpec[];
};

export const SERVER_TABLE_SHAPES: readonly ServerTableShape[] = Object.values(TABLE_NAME).map(
  (name) => ({ name, columns: columnSpecsOf(ROW_SCHEMAS[name].extend(rowCreatedShape)) }),
);
