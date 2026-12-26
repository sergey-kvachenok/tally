import { type LocalDb, withTransactions } from '../local-db';

// Tests only: a LocalDb that records every statement by operation and table ("select workouts",
// "savepoint"), so a test holds an operation's statements under a ceiling (state-model.md).
// Savepoints are counted too (the transaction is built on this driver).

type CountingDb = LocalDb & {
  readonly statements: () => number;
  /** Statements per "op table" key, e.g. { 'select workouts': 1, savepoint: 2 }. */
  readonly byOp: () => Readonly<Record<string, number>>;
  readonly reset: () => void;
};

/** "select user_settings", "insert workouts", "savepoint": the operation and its first table. */
const keyOf = (sql: string): string => {
  const op = (/^\s*(\w+)/.exec(sql)?.[1] ?? '').toLowerCase();
  const ctes = new Set([...sql.matchAll(/(\w+)\s*(?:\([^)]*\))?\s+AS\s+\(/gi)].map((m) => m[1]));
  const table = [...sql.matchAll(/\b(?:FROM|JOIN|INTO|UPDATE)\s+(\w+)/gi)]
    .map((m) => m[1] ?? '')
    .find((name) => !ctes.has(name));
  return table === undefined ? op : `${op === 'with' ? 'select' : op} ${table}`;
};

export const countingDb = (raw: LocalDb): CountingDb => {
  const ops: Record<string, number> = {};
  const count = (sql: string) => {
    const key = keyOf(sql);
    ops[key] = (ops[key] ?? 0) + 1;
  };
  const counted = withTransactions({
    all: (sql, params = []) => {
      count(sql);
      return raw.all(sql, params);
    },
    run: (sql, params) => {
      count(sql);
      raw.run(sql, params);
    },
    exec: (sql) => {
      count(sql);
      raw.exec(sql);
    },
    inTransaction: () => raw.inTransaction(),
  });
  return {
    ...counted,
    statements: () => Object.values(ops).reduce((a, b) => a + b, 0),
    byOp: () => ({ ...ops }),
    reset: () => {
      for (const key of Object.keys(ops)) Reflect.deleteProperty(ops, key);
    },
  };
};
