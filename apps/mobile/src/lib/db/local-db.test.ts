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
});
