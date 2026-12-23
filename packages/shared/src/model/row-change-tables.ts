import {
  TABLE_KEY,
  TABLE_NAME,
  TABLE_OPS,
  TABLE_OWNER,
  TABLE_UNIQUE,
} from './row-change-tables.generated';

// The tables a command's row changes may write, each table's key, the field that names its owner,
// the operations it accepts and the fields only one row of it may hold together: generated from the
// server's SQL allowlist and the tables' own keys
// (row-change-tables.generated.ts; how it is regenerated: .claude/rules/supabase.md).

export { TABLE_KEY, TABLE_NAME, TABLE_OPS, TABLE_OWNER, TABLE_UNIQUE };

export type TableName = (typeof TABLE_NAME)[keyof typeof TABLE_NAME];

/** Whether a text read from outside names one of the tables. */
export const isTableName = (text: string): text is TableName =>
  Object.values<string>(TABLE_NAME).includes(text);

/** The operations a command may send for a table. */
export type TableOp<T extends TableName> = (typeof TABLE_OPS)[T][number];
