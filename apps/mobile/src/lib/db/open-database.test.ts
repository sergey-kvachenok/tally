import { copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { testUuid } from '@tally/shared/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { connected } from './connect';
import { DatabaseRefused } from './database-refused';
import { countingDb } from './testing/counting-db';
import { nodeDriver, openNodeFileDb } from './testing/node-local-db';

// The opening of a database that is a file, as the one of the app is: what is refused stays as it is.

let folder: string;
let path: string;
beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), 'tally-'));
  path = join(folder, 'tally.db');
});
afterEach(() => {
  rmSync(folder, { recursive: true });
});

/** So many that the middle of the file is theirs. */
const GROUPS = 4000;

/** A database of the app with some rows, closed. */
const makeDatabase = (): void => {
  const db = openNodeFileDb(path);
  db.transaction(() => {
    for (let n = 0; n < GROUPS; n += 1) {
      db.run('INSERT INTO own_groups (id, name) VALUES (?, ?)', [
        testUuid(n),
        `group ${String(n)}`,
      ]);
    }
  });
  db.close();
};

/** Zeroes the middle of the file: its header, and the pages the start reads, stay whole. */
const breakMiddle = (): void => {
  const bytes = readFileSync(path);
  const half = Math.floor(bytes.length / 2);
  bytes.fill(0xff, half, half + 8192);
  writeFileSync(path, bytes);
};

const refusalOf = (open: () => unknown): DatabaseRefused => {
  try {
    open();
  } catch (error) {
    if (error instanceof DatabaseRefused) return error;
    throw error;
  }
  throw new Error('it was opened');
};
const rowsIn = (file: string): number => {
  const driver = nodeDriver(file);
  const rows = Number(driver.all('SELECT count(*) AS n FROM own_groups')[0]?.n);
  driver.close();
  return rows;
};

describe('a database is opened', () => {
  it('new, then as it was left, with the references enforced and a write-ahead journal', () => {
    makeDatabase();
    const db = openNodeFileDb(path);
    expect(db.all('SELECT count(*) AS n FROM own_groups')).toEqual([{ n: GROUPS }]);
    expect(db.all('PRAGMA foreign_keys')).toEqual([{ foreign_keys: 1 }]);
    expect(db.all('PRAGMA journal_mode')).toEqual([{ journal_mode: 'wal' }]);
    db.close();
  });

  it('with the changes that are only in its journal after the app was killed', () => {
    const db = openNodeFileDb(path);
    db.run('INSERT INTO own_groups (id, name) VALUES (?, ?)', [testUuid(1), 'x']);
    const killed = join(folder, 'killed.db');
    copyFileSync(path, killed);
    copyFileSync(`${path}-wal`, `${killed}-wal`);
    db.close();
    const again = openNodeFileDb(killed);
    expect(again.all('SELECT name FROM own_groups')).toEqual([{ name: 'x' }]);
    again.close();
  });

  it('and closed with nothing left open in it, whatever a driver does by itself', () => {
    makeDatabase();
    const driver = nodeDriver(path);
    const exec = vi.fn((sql: string) => {
      driver.exec(sql);
    });
    const db = connected({ ...driver, exec });
    db.exec('BEGIN');
    db.run('DELETE FROM own_groups');
    db.close();
    expect(exec).toHaveBeenLastCalledWith('ROLLBACK');
    expect(rowsIn(path)).toBe(GROUPS);
  });

  it('a second time without a write', () => {
    makeDatabase();
    const driver = countingDb(connected(nodeDriver(path)));
    openNodeFileDb(path, undefined, () => driver).close();
    expect(Object.keys(driver.byOp())).toEqual(['pragma']);
  });
});

describe('a database is refused', () => {
  it('that is newer than the app: every row and the version stay', () => {
    makeDatabase();
    const newer = nodeDriver(path);
    newer.exec('ALTER TABLE own_groups ADD COLUMN colour TEXT');
    newer.exec('PRAGMA user_version = 99');
    newer.close();
    expect(refusalOf(() => openNodeFileDb(path)).reason).toBe('newer');
    const after = nodeDriver(path);
    expect(after.all('PRAGMA user_version')).toEqual([{ user_version: 99 }]);
    expect(after.all('SELECT count(colour IS NULL) AS n FROM own_groups')).toEqual([{ n: GROUPS }]);
    after.close();
  });

  it.each([
    ['with a broken page inside', breakMiddle],
    [
      'that is no database',
      () => {
        writeFileSync(path, 'not a database '.repeat(1000));
      },
    ],
    [
      'that was cut short',
      () => {
        writeFileSync(path, readFileSync(path).subarray(0, 20_000));
      },
    ],
  ])('%s: not one byte of it changes', (_name, damage) => {
    makeDatabase();
    damage();
    const before = readFileSync(path);
    expect(refusalOf(() => openNodeFileDb(path)).reason).toBe('damaged');
    expect(readFileSync(path).equals(before)).toBe(true);
  });

  it.each([
    [
      'missing',
      () => {
        rmSync(path);
      },
    ],
    [
      'empty',
      () => {
        writeFileSync(path, '');
      },
    ],
  ])(
    'that is %s beside its journal: SQLite never sees it, and the journal stays',
    (_name, lose) => {
      const db = openNodeFileDb(path);
      db.run('INSERT INTO own_groups (id, name) VALUES (?, ?)', [testUuid(1), 'x']);
      const journal = readFileSync(`${path}-wal`);
      db.close();
      lose();
      writeFileSync(`${path}-wal`, journal);
      const connect = vi.fn(() => nodeDriver(path));
      expect(refusalOf(() => openNodeFileDb(path, undefined, connect)).reason).toBe('damaged');
      expect(connect).not.toHaveBeenCalled();
      expect(readFileSync(`${path}-wal`).equals(journal)).toBe(true);
    },
  );

  it('and closed; another failure of the opening is said as it is, and closes it too', () => {
    makeDatabase();
    const driver = nodeDriver(path);
    const close = vi.fn(() => {
      driver.close();
    });
    const all = (sql: string) => {
      if (sql.includes('quick_check')) throw new Error('the disk is away');
      return driver.all(sql);
    };
    expect(() => openNodeFileDb(path, undefined, () => ({ ...driver, all, close }))).toThrow(
      'the disk is away',
    );
    expect(close).toHaveBeenCalledOnce();
    expect(rowsIn(path)).toBe(GROUPS);
  });
});

it('a database that is found broken while it is used says so once and runs nothing more', () => {
  makeDatabase();
  breakMiddle();
  const told: string[] = [];
  const db = connected(nodeDriver(path), ({ reason }) => told.push(reason));
  const read = () => db.all('SELECT name FROM own_groups');
  const write = () => {
    db.transaction(() => {
      db.run('INSERT INTO own_groups (id, name) VALUES (?, ?)', [testUuid(GROUPS), 'x']);
    });
  };
  expect(refusalOf(read).message).toBe(
    'the database is damaged: SQLite could not read it, code 11',
  );
  expect(refusalOf(write).reason).toBe('damaged');
  expect(told).toEqual(['damaged']);
  db.close();
});
