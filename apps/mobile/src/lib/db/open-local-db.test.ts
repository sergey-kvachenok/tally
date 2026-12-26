import { DatabaseSync } from 'node:sqlite';

import { afterEach, describe, expect, it, vi } from 'vitest';

import { openLocalDb } from './open-local-db';

// The adapter over expo-sqlite, whose own ways it must not fall into: a connection it still holds is given
// again unless a new one is asked for, and execSync says a failure of SQLite without its result code. Both
// were read in its native source and seen on Android; the fake below does the same.

const native = vi.hoisted(() => ({ open: vi.fn(), damaged: false }));
vi.mock('expo-sqlite', () => ({
  defaultDatabaseDirectory: '/data',
  openDatabaseSync: native.open,
}));
vi.mock('expo-file-system', () => ({
  File: class {
    readonly exists = false;
  },
}));

const DAMAGE = 'database disk image is malformed';

const openFake = () => {
  const db = new DatabaseSync(':memory:');
  const prepared = (sql: string) => {
    if (native.damaged) throw new Error(`Error code 11: ${DAMAGE}`);
    return db.prepare(sql);
  };
  return {
    getAllSync: (sql: string, params: string[]) => prepared(sql).all(...params),
    runSync: (sql: string, params: string[]) => prepared(sql).run(...params),
    execSync: (sql: string) => {
      if (native.damaged) throw new Error(DAMAGE);
      db.exec(sql);
    },
    isInTransactionSync: () => db.isTransaction,
    closeSync: () => {
      db.close();
    },
  };
};

afterEach(() => {
  native.damaged = false;
});

describe('the database of the app', () => {
  it('is opened with a connection of its own each time', () => {
    native.open.mockImplementation(openFake);
    openLocalDb(() => undefined).close();
    expect(native.open).toHaveBeenCalled();
    for (const [, options] of native.open.mock.calls) {
      expect(options).toEqual({ useNewConnection: true });
    }
  });

  it('is known to be damaged by a statement without values too', () => {
    native.open.mockImplementation(openFake);
    const told: string[] = [];
    const db = openLocalDb(({ reason }) => told.push(reason));
    native.damaged = true;
    expect(() => {
      db.exec('DELETE FROM own_groups');
    }).toThrow('code 11');
    expect(told).toEqual(['damaged']);
  });
});
