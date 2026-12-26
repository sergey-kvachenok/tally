import { openDatabaseSync } from 'expo-sqlite';

import { connected } from './connect';
import type { LocalDb } from './local-db';
import { migrateLocalDb } from './migrate';

/** File name of the app database. */
const LOCAL_DB_NAME = 'tally.db';

/** Opens the app database through expo-sqlite's synchronous API and migrates it. */
export const openLocalDb = (): LocalDb => {
  const native = openDatabaseSync(LOCAL_DB_NAME);
  native.execSync('PRAGMA journal_mode = WAL;');
  const db = connected({
    all: (sql, params = []) => native.getAllSync(sql, [...params]),
    run: (sql, params = []) => {
      native.runSync(sql, [...params]);
    },
    exec: (sql) => {
      native.execSync(sql);
    },
    inTransaction: () => native.isInTransactionSync(),
  });
  migrateLocalDb(db);
  return db;
};
