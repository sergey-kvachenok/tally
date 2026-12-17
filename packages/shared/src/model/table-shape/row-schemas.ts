import type { z } from 'zod';

import { rowClockShape } from '../row-fields';
import { TABLE_NAME, type TableName } from '../table-name';
import { userSettingsSchema } from '../user';

// Per command-written table: the schema of its stored row (the row schema plus the row clocks).
// It owns the table's column names and types and, through the generated DDL, its shape on the
// phone (SQLite) and on the server (Postgres).

export const ROW_SCHEMAS: Readonly<Record<TableName, z.ZodObject>> = {
  [TABLE_NAME.UserSettings]: userSettingsSchema.extend(rowClockShape),
};
