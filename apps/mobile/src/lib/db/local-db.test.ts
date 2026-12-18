import { DatabaseSync } from 'node:sqlite';

import { describe, expect, it } from 'vitest';

import { type SqlRow, withTransactions } from './local-db';

// The transactions every adapter gets (withTransactions): one savepoint level per call, unwound
// exactly once whatever failed.

const RELEASE = 'RELEASE ';

/** node:sqlite behind the driver surface, whose next RELEASE fails once when armed. */
const flakyReleaseDb = () => {
  const native = new DatabaseSync(':memory:');
  let failNextRelease = false;
  const db = withTransactions({
    all: (sql, params = []) => native.prepare(sql).all(...params) as unknown as readonly SqlRow[],
    run: (sql, params = []) => {
      native.prepare(sql).run(...params);
    },
    exec: (sql) => {
      if (failNextRelease && sql.startsWith(RELEASE)) {
        failNextRelease = false;
        throw new Error('release failed');
      }
      native.exec(sql);
    },
  });
  return {
    db,
    armReleaseFailure: () => {
      failNextRelease = true;
    },
  };
};

describe('withTransactions', () => {
  it('after a failed RELEASE, rolls the level back and the next transaction works', () => {
    const { db, armReleaseFailure } = flakyReleaseDb();
    db.exec('CREATE TABLE t (v INTEGER)');
    armReleaseFailure();
    expect(() => {
      db.transaction(() => {
        db.run('INSERT INTO t (v) VALUES (1)');
      });
    }).toThrow('release failed');
    db.transaction(() => {
      db.run('INSERT INTO t (v) VALUES (2)');
    });
    expect(db.all('SELECT v FROM t')).toEqual([{ v: 2 }]);
  });
});
