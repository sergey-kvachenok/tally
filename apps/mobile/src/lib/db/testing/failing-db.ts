import { type LocalDb, withTransactions } from '../local-db';

// Tests only: a LocalDb over another one's driver whose next statement containing the armed text
// throws, once, before it runs. Savepoints pass through it too (the transaction is built on it).

type FailingDb = LocalDb & {
  /** From now on the first statement that contains `text` throws; the ones after it run. */
  readonly failOnce: (text: string) => void;
};

export const INJECTED_FAILURE = 'injected SQLite failure';

export const failingDb = (raw: LocalDb): FailingDb => {
  let armed: string | null = null;
  const pass = (sql: string): string => {
    if (armed !== null && sql.includes(armed)) {
      armed = null;
      throw new Error(INJECTED_FAILURE);
    }
    return sql;
  };
  const db = withTransactions({
    all: (sql, params) => raw.all(pass(sql), params),
    run: (sql, params) => {
      raw.run(pass(sql), params);
    },
    exec: (sql) => {
      raw.exec(pass(sql));
    },
    inTransaction: () => raw.inTransaction(),
  });
  return {
    ...db,
    failOnce: (text) => {
      armed = text;
    },
  };
};
