import { CATALOG_TABLES } from './schema/catalog';
import { LIBRARY_TABLES } from './schema/library';
import { LOCAL_TABLES } from './schema/local';
import { PROGRAM_TABLES } from './schema/programs';
import { TEMPLATE_TABLES } from './schema/templates';
import { WORKOUT_TABLES } from './schema/workouts';

// Local SQLite migrations, forward-only, applied in order on app start by the db layer
// (S2). A migration never edits an earlier one; `user_version` records the last applied.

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
];

export const LOCAL_SCHEMA_VERSION = LOCAL_MIGRATIONS[LOCAL_MIGRATIONS.length - 1]?.version ?? 0;
