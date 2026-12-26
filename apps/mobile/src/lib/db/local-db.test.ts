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

  /** A database whose ROLLBACK TO fails once, and a way to insert into it. */
  const unableToRollBack = () => {
    const db = failingDb(openNodeLocalDb());
    db.exec('CREATE TABLE t (v INTEGER)');
    db.failOnce('ROLLBACK TO');
    const insert = (v: number) => {
      db.run('INSERT INTO t (v) VALUES (?)', [v]);
    };
    return { db, insert, values: () => db.all('SELECT v FROM t').map(({ v }) => v) };
  };

  // What is thrown may be nothing at all, as a rejected value is.
  it.each([[new Error('a bug')], [null], [undefined]])(
    'writes nothing of the whole transaction once a level inside it could not be taken back: %s',
    (thrown) => {
      const { db, insert, values } = unableToRollBack();
      expect(() => {
        db.transaction(() => {
          insert(1);
          try {
            db.transaction(() => {
              insert(2);
              // eslint-disable-next-line @typescript-eslint/only-throw-error -- that is the case
              throw thrown;
            });
          } catch {
            // Its caller goes on.
          }
        });
      }).toThrow('its transaction was rolled back');
      expect(values()).toEqual([]);
      insert(3);
      expect(values()).toEqual([3]);
    },
  );

  it('takes a rollback that failed back before the next statement', () => {
    const { db, insert, values } = unableToRollBack();
    expect(() => {
      db.transaction(() => {
        insert(1);
        throw new Error('a bug');
      });
    }).toThrow('a bug');
    insert(2);
    expect(values()).toEqual([2]);
    expect(db.inTransaction()).toBe(false);
  });
});
