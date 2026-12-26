import { File } from 'expo-file-system';
import { defaultDatabaseDirectory, openDatabaseSync } from 'expo-sqlite';

import { reportError } from '../errors/error-sink';
import { checkDatabase, type DatabaseSource } from './check-database';
import type { DatabaseRefused } from './database-refused';
import type { LocalDb, LocalDbDriver, SqlValue } from './local-db';
import { openDatabase } from './open-database';

/** File name of the app database, and of its copy that is only checked. */
const LOCAL_DB_NAME = 'tally.db';
const COPY_NAME = 'tally-check.db';
/** What SQLite adds to the name for the write-ahead journal, and for the index of the journal. */
const JOURNAL_SUFFIX = '-wal';
const INDEX_SUFFIX = '-shm';

const fileOf = (name: string): File => new File(`file://${String(defaultDatabaseDirectory)}`, name);
const sizeOf = (file: File): number => (file.exists ? file.size : 0);

/** How expo-sqlite says a failure of SQLite: its result code is only in the text. */
const SQLITE_FAILURE = /Error code (\d+)/;

const codeOf = (error: unknown): number | null => {
  const code = error instanceof Error ? SQLITE_FAILURE.exec(error.message)?.[1] : undefined;
  return code === undefined ? null : Number(code);
};

/**
 * A database of the app through expo-sqlite's synchronous API. The connection is a new one: expo-sqlite would
 * give the one there is again, with what is open in it, when that one did not close.
 */
const connectTo = (name: string): LocalDbDriver => {
  const native = openDatabaseSync(name, { useNewConnection: true });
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

/** The files of a database of that name. */
const filesOf = (name: string) => ({
  main: fileOf(name),
  journal: fileOf(`${name}${JOURNAL_SUFFIX}`),
});

const copyFiles = (): void => {
  const [from, to] = [filesOf(LOCAL_DB_NAME), filesOf(COPY_NAME)];
  from.main.copySync(to.main);
  from.journal.copySync(to.journal);
};

const deleteCopy = (): void => {
  for (const name of [COPY_NAME, `${COPY_NAME}${JOURNAL_SUFFIX}`, `${COPY_NAME}${INDEX_SUFFIX}`]) {
    const file = fileOf(name);
    if (file.exists) file.delete();
  }
};

const LOCAL_DB: DatabaseSource = {
  sizes: () => {
    const { main, journal } = filesOf(LOCAL_DB_NAME);
    return { main: sizeOf(main), journal: sizeOf(journal) };
  },
  connect: () => connectTo(LOCAL_DB_NAME),
  copy: { make: copyFiles, connect: () => connectTo(COPY_NAME), drop: deleteCopy },
};

/** Throws a DatabaseRefused while the app database may not be opened (checkDatabase). */
export const checkLocalDb = (): void => {
  checkDatabase(LOCAL_DB, reportError);
};

/** Opens the app database (openDatabase); `onDamaged` is told when it is found broken while it is used. */
export const openLocalDb = (onDamaged: (refused: DatabaseRefused) => void): LocalDb =>
  openDatabase(LOCAL_DB, onDamaged);
