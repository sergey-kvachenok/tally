import { TABLE_KEY, TABLE_NAME, TABLE_OPS, TABLE_OWNER } from './row-change-tables.generated';

// The tables a command's row changes may write, each table's key, the field that names its owner and
// the operations it accepts: generated from the server's SQL allowlist and the tables' own keys
// (row-change-tables.generated.ts; how it is regenerated: .claude/rules/supabase.md).

export { TABLE_KEY, TABLE_NAME, TABLE_OPS, TABLE_OWNER };

export type TableName = (typeof TABLE_NAME)[keyof typeof TABLE_NAME];

/** The operations a command may send for a table. */
export type TableOp<T extends TableName> = (typeof TABLE_OPS)[T][number];
