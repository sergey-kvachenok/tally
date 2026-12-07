import { TABLE_NAME } from '@tally/shared/model';

import { type LocalDb, type SqlRow, type SqlValue, withTransactions } from '../local-db';

// Tests only: a LocalDb that records every statement by operation and table ("select sets",
// "savepoint"), and which reads were history: a select of workouts, cards or sets that
// returned a row of another workout than the active one, or excluded the active workout
// (`<> ?` with its id). Savepoints are counted too (the transaction is built on this driver).

export type CountingDb = LocalDb & {
  readonly statements: () => number;
  /** Statements per "op table" key, e.g. { 'select sets': 1, savepoint: 2 }. */
  readonly byOp: () => Readonly<Record<string, number>>;
  readonly historyReads: () => number;
  readonly reset: () => void;
};

const HISTORY_TABLES = new Set<string>([
  TABLE_NAME.Workouts,
  TABLE_NAME.WorkoutExercises,
  TABLE_NAME.Sets,
]);

const ACTIVE_SQL = `SELECT id FROM ${TABLE_NAME.Workouts}
WHERE finished_at IS NULL AND deleted_at IS NULL ORDER BY started_at DESC LIMIT 1`;

/** "select sets", "insert outbox", "savepoint": the operation and the first table it names. */
export const keyOf = (sql: string): string => {
  const op = (/^\s*(\w+)/.exec(sql)?.[1] ?? '').toLowerCase();
  const ctes = new Set([...sql.matchAll(/(\w+)\s*(?:\([^)]*\))?\s+AS\s+\(/gi)].map((m) => m[1]));
  const tables = [...sql.matchAll(/\b(?:FROM|JOIN|INTO|UPDATE)\s+(\w+)/gi)]
    .map((m) => m[1] ?? '')
    .filter((name) => !ctes.has(name));
  const table = op === 'with' ? tables.find((t) => HISTORY_TABLES.has(t)) : tables[0];
  return table === undefined ? op : `${op === 'with' ? 'select' : op} ${table}`;
};

const isHistory = (
  raw: LocalDb,
  sql: string,
  params: readonly SqlValue[],
  rows: readonly SqlRow[],
) => {
  const key = keyOf(sql);
  const table = key.split(' ')[1] ?? '';
  if (!key.startsWith('select') || !HISTORY_TABLES.has(table)) return false;
  const active = raw.all(ACTIVE_SQL)[0]?.id ?? null;
  if (/<>\s*\?/.test(sql) && params.includes(active)) return true;
  const cards = new Set(
    raw
      .all(`SELECT id FROM ${TABLE_NAME.WorkoutExercises} WHERE workout_id = ?`, [active])
      .map((r) => r.id),
  );
  return rows.some((row) =>
    table === TABLE_NAME.Sets
      ? row.workout_exercise_id !== undefined && !cards.has(row.workout_exercise_id)
      : table === TABLE_NAME.Workouts
        ? row.id !== undefined && row.id !== active
        : row.workout_id !== undefined && row.workout_id !== active,
  );
};

export const countingDb = (raw: LocalDb): CountingDb => {
  const ops: Record<string, number> = {};
  let history = 0;
  const count = (sql: string) => {
    const key = keyOf(sql);
    ops[key] = (ops[key] ?? 0) + 1;
  };
  const counted = withTransactions({
    all: (sql, params = []) => {
      count(sql);
      const rows = raw.all(sql, params);
      if (isHistory(raw, sql, params, rows)) history += 1;
      return rows;
    },
    run: (sql, params) => {
      count(sql);
      raw.run(sql, params);
    },
    exec: (sql) => {
      count(sql);
      raw.exec(sql);
    },
  });
  return {
    ...counted,
    statements: () => Object.values(ops).reduce((a, b) => a + b, 0),
    byOp: () => ({ ...ops }),
    historyReads: () => history,
    reset: () => {
      for (const key of Object.keys(ops)) Reflect.deleteProperty(ops, key);
      history = 0;
    },
  };
};
