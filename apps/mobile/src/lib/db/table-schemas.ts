import { snakeOf, TABLE_KEY, TABLE_OWNER, type TableName } from '@tally/shared/model';

// The phone's lookups over the command-written tables, whose stored row schemas are
// ROW_SCHEMAS (@tally/shared/model).

/** Primary key column (snake_case) per table; RowChange.id holds its value. */
export const primaryKeyOf = (table: TableName): string => snakeOf(TABLE_KEY[table]);

/** The column (snake_case) that names a row's owner, per table. */
export const ownerColumnOf = (table: TableName): string => snakeOf(TABLE_OWNER[table]);

/** Whether a row's key is its owner (one row per user): a change's id then names the owner too. */
export const isKeyedByOwner = (table: TableName): boolean =>
  primaryKeyOf(table) === ownerColumnOf(table);
