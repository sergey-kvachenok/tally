import type { z } from 'zod';

import type { TableName } from '../row-change-tables';
import { rowClockShape } from '../row-fields';
import { userSettingsSchema } from '../user';

// Per synced table: the schema of its stored row (the row schema plus the row clocks), under the
// table's name. It owns the table's column names and types and, through the generated DDL, its
// shape on the phone (SQLite) and on the server (Postgres). The table names are its own: the DDL
// is rendered without the allowlist, and the type below fails to compile when the allowlist
// names a table that has no row schema here.

/** Every allowlisted table has a row schema; other synced tables may have one too. */
type AllowlistedHaveRowSchemas = Readonly<Record<TableName, z.ZodObject>> &
  Readonly<Record<string, z.ZodObject>>;

export const ROW_SCHEMAS = {
  user_settings: userSettingsSchema.extend(rowClockShape),
} as const satisfies AllowlistedHaveRowSchemas;
