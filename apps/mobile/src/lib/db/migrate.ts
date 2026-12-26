import type { LocalDb } from './local-db';
import { LOCAL_MIGRATIONS } from './migrations';

/** The version a database was brought to; 0: a new one. */
export const versionOf = (db: LocalDb): number =>
  Number(db.all('PRAGMA user_version')[0]?.user_version ?? 0);

/**
 * Applies the migrations newer than PRAGMA user_version, each in its own transaction, and
 * records the version. Running it again is a no-op. Returns the version reached.
 */
export const migrateLocalDb = (db: LocalDb): number => {
  let current = versionOf(db);
  for (const migration of LOCAL_MIGRATIONS) {
    if (migration.version <= current) continue;
    db.transaction(() => {
      for (const statement of migration.statements) db.exec(statement);
      db.exec(`PRAGMA user_version = ${String(migration.version)}`);
    });
    current = migration.version;
  }
  return current;
};
