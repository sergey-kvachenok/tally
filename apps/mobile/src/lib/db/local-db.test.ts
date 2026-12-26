import { describe, expect, it } from 'vitest';

import { failingDb, INJECTED_FAILURE } from './testing/failing-db';
import { openNodeLocalDb } from './testing/node-local-db';

// The transactions every adapter gets (withTransactions): one savepoint level per call, unwound
// exactly once whatever failed.

describe('withTransactions', () => {
  it('after a failed RELEASE, rolls the level back and the next transaction works', () => {
    const db = failingDb(openNodeLocalDb());
    db.exec('CREATE TABLE t (v INTEGER)');
    db.failOnce('RELEASE ');
    expect(() => {
      db.transaction(() => {
        db.run('INSERT INTO t (v) VALUES (1)');
      });
    }).toThrow(INJECTED_FAILURE);
    db.transaction(() => {
      db.run('INSERT INTO t (v) VALUES (2)');
    });
    expect(db.all('SELECT v FROM t')).toEqual([{ v: 2 }]);
  });

  /** A database with a row of `v` 0 that has no room for a text of a million letters. */
  const fullDb = () => {
    const db = openNodeLocalDb();
    db.exec('CREATE TABLE t (v)');
    db.run('INSERT INTO t VALUES (0)');
    db.exec('PRAGMA max_page_count = 20');
    const fill = () => {
      db.run('INSERT INTO t VALUES (?)', ['x'.repeat(1_000_000)]);
    };
    return { db, fill, values: () => db.all('SELECT v FROM t').map(({ v }) => v) };
  };
  const FULL = 'database or disk is full';

  it('says why it failed when SQLite rolled all of it back by itself', () => {
    const { db, fill, values } = fullDb();
    expect(() => {
      db.transaction(() => {
        db.run('INSERT INTO t VALUES (1)');
        db.transaction(fill);
      });
    }).toThrow(FULL);
    db.transaction(() => {
      db.run('INSERT INTO t VALUES (2)');
    });
    expect(values()).toEqual([0, 2]);
  });

  it('writes nothing more after that, when its caller goes on', () => {
    const { db, fill, values } = fullDb();
    const later = () => {
      db.run('INSERT INTO t VALUES (1)');
    };
    expect(() => {
      db.transaction(() => {
        expect(fill).toThrow(FULL);
        expect(later).toThrow('its transaction was rolled back');
        expect(() => {
          db.transaction(later);
        }).toThrow('its transaction was rolled back');
      });
    }).toThrow('its transaction was rolled back');
    expect(values()).toEqual([0]);
  });

  it('runs nothing more once a rollback failed too', () => {
    const raw = openNodeLocalDb();
    const db = failingDb(raw);
    db.exec('CREATE TABLE t (v INTEGER)');
    db.failOnce('ROLLBACK TO');
    const insert = () => {
      db.run('INSERT INTO t (v) VALUES (1)');
    };
    expect(() => {
      db.transaction(() => {
        insert();
        throw new Error('a bug');
      });
    }).toThrow('a bug');
    expect(insert).toThrow('its transaction was rolled back');
  });
});
