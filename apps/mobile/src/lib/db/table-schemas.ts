import { TABLE_KEY, TABLE_NAME, type TableName, userSettingsSchema } from '@tally/shared/model';
import type { z } from 'zod';

import { snakeOf } from './column-case';

// Per command-written table: its row schema (column types) and its primary key. The phone
// keeps every one of them.

export const ROW_SCHEMAS: Readonly<Record<TableName, z.ZodObject>> = {
  [TABLE_NAME.UserSettings]: userSettingsSchema,
};

/** Primary key column (snake_case) per table; RowChange.id holds its value. */
export const primaryKeyOf = (table: TableName): string => snakeOf(TABLE_KEY[table]);
