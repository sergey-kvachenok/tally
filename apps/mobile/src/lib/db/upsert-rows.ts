import type { LocalDb, SqlValue } from './local-db';
import { chunked, sqlTuples } from './sql-list';

/** Rows per INSERT (SQLite allows 32766 parameters; tables have under 40 columns). */
const UPSERT_CHUNK = 500;

/**
 * Writes `rows` (values by column, each with every one of `columns`) into `table`, a row whose `key`
 * is taken updated in place: one statement per UPSERT_CHUNK rows. ON CONFLICT DO UPDATE, never
 * REPLACE: REPLACE deletes first and would cascade.
 */
export const upsertRows = (
  db: LocalDb,
  table: string,
  key: readonly string[],
  columns: readonly string[],
  rows: readonly Readonly<Record<string, SqlValue>>[],
): void => {
  const updates = columns.filter((c) => !key.includes(c)).map((c) => `${c} = excluded.${c}`);
  const onConflict = updates.length === 0 ? 'NOTHING' : `UPDATE SET ${updates.join(', ')}`;
  for (const chunk of chunked(rows, UPSERT_CHUNK)) {
    db.run(
      `INSERT INTO ${table} (${columns.join(', ')}) VALUES ${sqlTuples(chunk.length, columns.length)}
       ON CONFLICT (${key.join(', ')}) DO ${onConflict}`,
      chunk.flatMap((values) => columns.map((c) => values[c] ?? null)),
    );
  }
};
