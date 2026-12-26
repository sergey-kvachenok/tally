import { LOCAL_SCHEMA_V1 } from './schema/local-schema-v1.generated';

// Local SQLite migrations, applied in order on app start by migrateLocalDb; `PRAGMA
// user_version` records the last applied. Until the first install they may be rewritten
// (decisions/local-data.md, "Migrations"); from it on they are forward-only. Version 1 is
// generated from the row schemas (schema/local-schema-module.ts), never written by hand.

type LocalMigration = {
  readonly version: number;
  readonly statements: readonly string[];
};

export const LOCAL_MIGRATIONS: readonly LocalMigration[] = [
  { version: 1, statements: LOCAL_SCHEMA_V1 },
];

/** The newest version this app knows. */
export const LATEST_VERSION = Math.max(...LOCAL_MIGRATIONS.map(({ version }) => version));
