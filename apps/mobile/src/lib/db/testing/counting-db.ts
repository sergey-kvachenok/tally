import { HISTORY_QUERY_MARK } from '../phone-read-model';
import type { LocalDb } from '../local-db';

// Tests only: a LocalDb that counts statements (all / run / exec) and history reads, so a test
// can say "this command ran N statements and read no history" (state-model.md).

export type CountingDb = LocalDb & {
  readonly statements: () => number;
  readonly historyReads: () => number;
  readonly reset: () => void;
};

export const countingDb = (db: LocalDb): CountingDb => {
  let statements = 0;
  let history = 0;
  const count = (sql: string) => {
    statements += 1;
    if (sql.includes(HISTORY_QUERY_MARK)) history += 1;
  };
  return {
    all: (sql, params) => {
      count(sql);
      return db.all(sql, params);
    },
    run: (sql, params) => {
      count(sql);
      db.run(sql, params);
    },
    exec: (sql) => {
      count(sql);
      db.exec(sql);
    },
    transaction: (fn) => db.transaction(fn),
    statements: () => statements,
    historyReads: () => history,
    reset: () => {
      statements = 0;
      history = 0;
    },
  };
};
