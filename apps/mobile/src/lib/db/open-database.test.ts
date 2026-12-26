import {
  copyFileSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { testUuid } from '@tally/shared/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { checkOpenDatabase } from './check-database';
import { connected } from './connect';
import { DatabaseRefused } from './database-refused';
import { countingDb } from './testing/counting-db';
import { nodeDriver, nodeFileSource, openNodeFileDb } from './testing/node-local-db';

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
    const drivers: ReturnType<typeof countingDb>[] = [];
    const connect = () => {
      const driver = countingDb(connected(nodeDriver(path)));
      drivers.push(driver);
      return driver;
    };
    openNodeFileDb(path, { connect }).close();
    // One reads whether it may be opened, the other opens it.
    expect(drivers.map((driver) => Object.keys(driver.byOp()))).toEqual([['pragma'], ['pragma']]);
  });
});

describe('a database is refused', () => {
  /** Every file in the folder of the database. */
  const files = () =>
    readdirSync(folder)
      .sort()
      .map((name) => [name, readFileSync(join(folder, name)).toString('base64')]);

  /** Writes past the opening; as in an app that was killed, the change may stay in the journal alone. */
  const write = (statements: readonly string[], isKilled: boolean): void => {
    const db = nodeDriver(path);
    for (const statement of statements) db.exec(statement);
    const [main, journal] = [readFileSync(path), readFileSync(`${path}-wal`)];
    db.close();
    if (!isKilled) return;
    writeFileSync(path, main);
    writeFileSync(`${path}-wal`, journal);
  };

  const NEWER = ['ALTER TABLE own_groups ADD COLUMN colour TEXT', 'PRAGMA user_version = 99'];
  const LAST = [`INSERT INTO own_groups (id, name) VALUES ('${testUuid(GROUPS)}', 'last')`];
  const unbroken = () => undefined;
  const makeGarbage = () => {
    writeFileSync(path, 'not a database '.repeat(1000));
  };
  const cutShort = () => {
    writeFileSync(path, readFileSync(path).subarray(0, 20_000));
  };

  describe.each([
    ['alone', false, ['tally.db']],
    ['with a journal beside it', true, ['tally.db', 'tally.db-wal']],
  ])('%s', (_where, isKilled, names) => {
    it.each([
      ['that is newer than the app', 'newer', NEWER, unbroken],
      ['with a broken page inside', 'damaged', LAST, breakMiddle],
      ['that is no database', 'damaged', LAST, makeGarbage],
      ['that was cut short', 'damaged', LAST, cutShort],
    ])('%s: not one byte of its files changes', (_name, reason, statements, damage) => {
      makeDatabase();
      write(statements, isKilled);
      damage();
      const before = files();
      expect(before.map(([name]) => name)).toEqual(names);
      expect(refusalOf(() => openNodeFileDb(path)).reason).toBe(reason);
      expect(files()).toEqual(before);
    });

    it('opens when it is sound, and no copy of it is left', () => {
      makeDatabase();
      write(LAST, isKilled);
      // What a start that was cut short left.
      writeFileSync(`${path}-check`, 'half a copy');
      openNodeFileDb(path).close();
      expect(files().map(([name]) => name)).toEqual(['tally.db']);
      expect(rowsIn(path)).toBe(GROUPS + 1);
    });
  });

  // A new reader takes a journal broken in the middle for one whose last write was interrupted; the
  // connection that is open would fold every page of it into the database when it closes.
  it('whose open connection wrote what is broken now: that one may not be closed', () => {
    makeDatabase();
    const open = openNodeFileDb(path);
    for (const first of [GROUPS, GROUPS * 2]) {
      open.transaction(() => {
        for (let n = first; n < first + 400; n += 1) {
          open.run('INSERT INTO own_groups (id, name) VALUES (?, ?)', [testUuid(n), 'new']);
        }
      });
    }
    const source = nodeFileSource(path);
    checkOpenDatabase(source);
    const journal = readFileSync(`${path}-wal`);
    const half = Math.floor(journal.length / 2);
    writeFileSync(`${path}-wal`, journal.fill(0xff, half, half + 12_288));
    const pair = () => [path, `${path}-wal`].map((name) => readFileSync(name).toString('base64'));
    const before = pair();
    const refusal = refusalOf(() => {
      checkOpenDatabase(source);
    });
    expect(refusal.reason).toBe('damaged');
    expect(pair()).toEqual(before);
    open.close();
  });

  it('as a copy that cannot be closed: the refusal stands, and the database is not touched', () => {
    makeDatabase();
    write(LAST, true);
    breakMiddle();
    const { copy } = nodeFileSource(path);
    if (copy === null) throw new Error('expected a copy');
    const connect = () => {
      const driver = copy.connect();
      const close = () => {
        driver.close();
        throw new Error('not closed');
      };
      return { ...driver, close };
    };
    const before = files();
    const open = () => openNodeFileDb(path, { copy: { ...copy, connect } });
    expect(refusalOf(open).reason).toBe('damaged');
    expect(files()).toEqual(before);
  });

  it.each([
    ['broken, is refused all the same', breakMiddle, 'damaged'],
    ['sound, opens', unbroken, null],
  ])('without the room for a copy one that is %s', (_name, damage, reason) => {
    makeDatabase();
    write(LAST, true);
    damage();
    const { copy } = nodeFileSource(path);
    if (copy === null) throw new Error('expected a copy');
    const make = () => {
      throw new Error('no space');
    };
    const said = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const open = () => openNodeFileDb(path, { copy: { ...copy, make } });
    if (reason === null) open().close();
    else expect(refusalOf(open).reason).toBe(reason);
    expect(said).toHaveBeenCalledExactlyOnceWith(
      '[tally] runtime: the database not checked as a copy: no space',
    );
    said.mockRestore();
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
      expect(refusalOf(() => openNodeFileDb(path, { connect })).reason).toBe('damaged');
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
    expect(() => openNodeFileDb(path, { connect: () => ({ ...driver, all, close }) })).toThrow(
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
