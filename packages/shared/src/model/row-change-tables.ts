import {
  TABLE_CASCADE,
  TABLE_KEY,
  TABLE_NAME,
  TABLE_OPS,
  TABLE_OWNER,
  TABLE_UNIQUE,
  TABLE_UNIQUE_WHILE_NULL,
} from './row-change-tables.generated';

// The tables a command's row changes may write, each table's key, the field that names its owner,
// the operations it accepts, the fields only one row of it may hold together, always or while
// another one is empty, and the fields that name a row the server deletes it with: generated from the server's SQL allowlist and the tables' own keys
// (row-change-tables.generated.ts; how it is regenerated: .claude/rules/supabase.md).

export {
  TABLE_CASCADE,
  TABLE_KEY,
  TABLE_NAME,
  TABLE_OPS,
  TABLE_OWNER,
  TABLE_UNIQUE,
  TABLE_UNIQUE_WHILE_NULL,
};

export type TableName = (typeof TABLE_NAME)[keyof typeof TABLE_NAME];

/** Whether a text read from outside names one of the tables. */
export const isTableName = (text: string): text is TableName =>
  Object.values<string>(TABLE_NAME).includes(text);

/** The operations a command may send for a table. */
export type TableOp<T extends TableName> = (typeof TABLE_OPS)[T][number];
