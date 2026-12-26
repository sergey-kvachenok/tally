import { File } from 'expo-file-system';
import { defaultDatabaseDirectory, openDatabaseSync } from 'expo-sqlite';

import type { DatabaseRefused } from './database-refused';
import type { LocalDb, LocalDbDriver, SqlValue } from './local-db';
import { openDatabase } from './open-database';

/** File name of the app database, and what SQLite adds to it for the write-ahead journal. */
const LOCAL_DB_NAME = 'tally.db';
const JOURNAL_SUFFIX = '-wal';

const sizeOf = (name: string): number => {
  const file = new File(`file://${String(defaultDatabaseDirectory)}`, name);
  return file.exists ? file.size : 0;
};

/** How expo-sqlite says a failure of SQLite: its result code is only in the text. */
const SQLITE_FAILURE = /Error code (\d+)/;

const codeOf = (error: unknown): number | null => {
  const code = error instanceof Error ? SQLITE_FAILURE.exec(error.message)?.[1] : undefined;
  return code === undefined ? null : Number(code);
};

/**
 * The app database through expo-sqlite's synchronous API. The connection is a new one: expo-sqlite would
 * give the one there is again, with what is open in it, when that one did not close.
 */
const connect = (): LocalDbDriver => {
  const native = openDatabaseSync(LOCAL_DB_NAME, { useNewConnection: true });
  const run = (sql: string, params: readonly SqlValue[] = []): void => {
    native.runSync(sql, [...params]);
  };
  return {
    all: (sql, params = []) => native.getAllSync(sql, [...params]),
    run,
    // Never execSync: it says a failure of SQLite without its result code.
    exec: (sql) => {
      run(sql);
    },
    inTransaction: () => native.isInTransactionSync(),
    codeOf,
    close: () => {
      native.closeSync();
    },
  };
};

/** Opens the app database (openDatabase); `onDamaged` is told when it is found broken while it is used. */
export const openLocalDb = (onDamaged: (refused: DatabaseRefused) => void): LocalDb =>
  openDatabase(
    {
      sizes: () => ({
        main: sizeOf(LOCAL_DB_NAME),
        journal: sizeOf(`${LOCAL_DB_NAME}${JOURNAL_SUFFIX}`),
      }),
      connect,
    },
    onDamaged,
  );
