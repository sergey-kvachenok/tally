import { DatabaseSync } from 'node:sqlite';

import { type LocalDb, type SqlRow, withTransactions } from '../local-db';
import { migrateLocalDb } from '../migrate';

// Test adapter: node:sqlite behind the same LocalDb surface the app gets from expo-sqlite.
// Imported only by *.test.ts files; never bundled into the app. Foreign keys stay off as in
// the app: the mirror receives rows from pull and Realtime in any order.

export const openNodeLocalDb = (): LocalDb => {
  const db = new DatabaseSync(':memory:', { enableForeignKeyConstraints: false });
  return withTransactions({
    all: (sql, params = []) => db.prepare(sql).all(...params) as unknown as readonly SqlRow[],
    run: (sql, params = []) => {
      db.prepare(sql).run(...params);
    },
    exec: (sql) => {
      db.exec(sql);
    },
  });
};

/** A fresh in-memory database with every local migration applied. */
export const openMigratedNodeDb = (): LocalDb => {
  const db = openNodeLocalDb();
  migrateLocalDb(db);
  return db;
};
