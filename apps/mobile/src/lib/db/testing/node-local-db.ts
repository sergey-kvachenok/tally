import { copyFileSync, existsSync, rmSync, statSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';

import { connected } from '../connect';
import type { DatabaseSource } from '../check-database';
import type { LocalDb, LocalDbDriver, SqlRow } from '../local-db';
import { openDatabase } from '../open-database';

// Test adapter: node:sqlite behind the same LocalDb surface the app gets from expo-sqlite.
// Imported only by *.test.ts files; never bundled into the app. The references are off when it opens, as
// in the app, so the one connecting function has to turn them on.

const IN_MEMORY = ':memory:';

const codeOf = (error: unknown): number | null =>
  error instanceof Error && 'errcode' in error ? Number(error.errcode) : null;

export const nodeDriver = (path: string = IN_MEMORY): LocalDbDriver => {
  const db = new DatabaseSync(path, { enableForeignKeyConstraints: false });
  return {
    all: (sql, params = []) => db.prepare(sql).all(...params) as unknown as readonly SqlRow[],
    run: (sql, params = []) => {
      db.prepare(sql).run(...params);
    },
    exec: (sql) => {
      db.exec(sql);
    },
    inTransaction: () => db.isTransaction,
    codeOf,
    close: () => {
      db.close();
    },
  };
};

const sizeOf = (path: string): number => (existsSync(path) ? statSync(path).size : 0);

/** The database at `path`, as the app has its own. */
export const nodeFileSource = (path: string): DatabaseSource => {
  const copy = `${path}-check`;
  return {
    sizes: () => ({ main: sizeOf(path), journal: sizeOf(`${path}-wal`) }),
    connect: () => nodeDriver(path),
    copy: {
      make: () => {
        copyFileSync(path, copy);
        copyFileSync(`${path}-wal`, `${copy}-wal`);
      },
      connect: () => nodeDriver(copy),
      drop: () => {
        for (const suffix of ['', '-wal', '-shm']) rmSync(`${copy}${suffix}`, { force: true });
      },
    },
  };
};

/** The database at `path`, opened as the app opens its own; `other`: what is not as in the app. */
export const openNodeFileDb = (path: string, other: Partial<DatabaseSource> = {}): LocalDb =>
  openDatabase({ ...nodeFileSource(path), ...other });

/** A new database in memory, through `connect`. */
export const memorySource = (connect: () => LocalDbDriver = nodeDriver): DatabaseSource => ({
  sizes: () => ({ main: 0, journal: 0 }),
  connect,
  copy: null,
});

/** An in-memory connection without a table. */
export const openNodeLocalDb = (): LocalDb => connected(nodeDriver());

/** A fresh in-memory database with every local migration applied. */
export const openMigratedNodeDb = (): LocalDb => openDatabase(memorySource());
