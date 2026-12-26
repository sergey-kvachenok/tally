import type { LocalDb, SqlValue } from '../local-db';

type Query = { readonly sql: string; readonly values: readonly SqlValue[] };

/** Tests only: how SQLite finds the rows of every query that `read` asks. */
export const plansOf = (db: LocalDb, read: (watched: LocalDb) => void): readonly string[][] => {
  const asked: Query[] = [];
  read({
    ...db,
    all: (sql, values = []) => {
      asked.push({ sql, values });
      return db.all(sql, values);
    },
  });
  return asked.map(({ sql, values }) =>
    db.all(`EXPLAIN QUERY PLAN ${sql}`, values).map(({ detail }) => String(detail)),
  );
};
