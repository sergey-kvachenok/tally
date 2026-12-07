import { CATALOG_TABLES } from './schema/catalog';
import { LIBRARY_TABLES } from './schema/library';
import {
  LOCAL_TABLES,
  LOCAL_TABLES_V2,
  LOCAL_TABLES_V3,
  LOCAL_TABLES_V4,
  LOCAL_TABLES_V5,
  LOCAL_TABLES_V6,
  LOCAL_TABLES_V7,
  LOCAL_TABLES_V9,
  LOCAL_TABLES_V10,
  LOCAL_TABLES_V11,
} from './schema/local';
import { PROGRAM_TABLES } from './schema/programs';
import { TEMPLATE_TABLES } from './schema/templates';
import { WORKOUT_TABLES, WORKOUT_TABLES_V8 } from './schema/workouts';

// Local SQLite migrations, forward-only, applied in order on app start by migrateLocalDb.
// A migration never edits an earlier one; `PRAGMA user_version` records the last applied.

export type LocalMigration = {
  readonly version: number;
  readonly statements: readonly string[];
};

export const LOCAL_MIGRATIONS: readonly LocalMigration[] = [
  {
    version: 1,
    statements: [
      ...CATALOG_TABLES,
      ...LIBRARY_TABLES,
      ...TEMPLATE_TABLES,
      ...PROGRAM_TABLES,
      ...WORKOUT_TABLES,
      ...LOCAL_TABLES,
    ],
  },
  { version: 2, statements: LOCAL_TABLES_V2 },
  { version: 3, statements: LOCAL_TABLES_V3 },
  { version: 4, statements: LOCAL_TABLES_V4 },
  { version: 5, statements: LOCAL_TABLES_V5 },
  { version: 6, statements: LOCAL_TABLES_V6 },
  { version: 7, statements: LOCAL_TABLES_V7 },
  { version: 8, statements: WORKOUT_TABLES_V8 },
  { version: 9, statements: LOCAL_TABLES_V9 },
  { version: 10, statements: LOCAL_TABLES_V10 },
  { version: 11, statements: LOCAL_TABLES_V11 },
];

export const LOCAL_SCHEMA_VERSION = LOCAL_MIGRATIONS[LOCAL_MIGRATIONS.length - 1]?.version ?? 0;
