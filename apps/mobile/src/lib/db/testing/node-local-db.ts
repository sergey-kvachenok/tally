import { DatabaseSync } from 'node:sqlite';

import { connected } from '../connect';
import type { LocalDb, SqlRow } from '../local-db';
import { migrateLocalDb } from '../migrate';

// Test adapter: node:sqlite behind the same LocalDb surface the app gets from expo-sqlite.
// Imported only by *.test.ts files; never bundled into the app. The references are off when it opens, as
// in the app, so the one connecting function has to turn them on.

export const openNodeLocalDb = (): LocalDb => {
  const db = new DatabaseSync(':memory:', { enableForeignKeyConstraints: false });
  return connected({
    all: (sql, params = []) => db.prepare(sql).all(...params) as unknown as readonly SqlRow[],
    run: (sql, params = []) => {
      db.prepare(sql).run(...params);
    },
    exec: (sql) => {
      db.exec(sql);
    },
    inTransaction: () => db.isTransaction,
  });
};

/** A fresh in-memory database with every local migration applied. */
export const openMigratedNodeDb = (): LocalDb => {
  const db = openNodeLocalDb();
  migrateLocalDb(db);
  return db;
};
