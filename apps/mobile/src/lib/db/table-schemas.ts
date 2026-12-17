import { TABLE_KEY, TABLE_NAME, type TableName, userSettingsSchema } from '@tally/shared/model';
import type { z } from 'zod';

import { snakeOf } from './column-case';

// Per command-written table: its row schema (column types, server-row validation) and its
// primary key. The phone mirrors every one of them.

export const ROW_SCHEMAS: Readonly<Record<TableName, z.ZodObject>> = {
  [TABLE_NAME.UserSettings]: userSettingsSchema,
};

/** Primary key column (snake_case) per table; RowChange.id holds its value. */
export const primaryKeyOf = (table: TableName): string => snakeOf(TABLE_KEY[table]);

/** Mirrored state tables in parent-first order (pull writes them in this order). */
export const MIRRORED_TABLES: readonly TableName[] = [TABLE_NAME.UserSettings];
