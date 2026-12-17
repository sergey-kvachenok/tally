import { LOCAL_TABLES } from './schema/local';

// Local SQLite migrations, applied in order on app start by migrateLocalDb; `PRAGMA
// user_version` records the last applied. Until the first install they may be rewritten
// (.claude/rules/supabase.md, "Migrations"); from it on they are forward-only.

export type LocalMigration = {
  readonly version: number;
  readonly statements: readonly string[];
};

export const LOCAL_MIGRATIONS: readonly LocalMigration[] = [
  { version: 1, statements: LOCAL_TABLES },
];

export const LOCAL_SCHEMA_VERSION = LOCAL_MIGRATIONS[LOCAL_MIGRATIONS.length - 1]?.version ?? 0;
