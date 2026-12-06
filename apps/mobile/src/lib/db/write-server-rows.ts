import { ROW_CHANGE_OP, type RowChange } from '@tally/shared/commands';
import { TABLE_NAME, type TableName } from '@tally/shared/model';

import type { LocalDb, SqlValue } from './local-db';
import { readPendingTouched } from './outbox';
import { snakeOf } from './row-mapper';
import { primaryKeyOf } from './table-schemas';
import { touchedKey } from './touched-rows';
import { writeRowChanges } from './write-row-changes';

// Server rows (pull, refusal repair) into the mirror, one row at a time inside one
// transaction: a row SQLite refuses is skipped and returned as an issue for the caller to
// report, never a rollback of the whole batch. A row a pending outbox command wrote is never
// overwritten (read inside the transaction). A server row wins a natural-key clash with a
// local row of another id (e.g. set 4 made on both phones), unless a pending command wrote it.

/** Secondary UNIQUE keys of the mirrored tables (schema/*.ts), as camelCase row fields. */
export const NATURAL_KEYS: Readonly<Partial<Record<TableName, readonly string[]>>> = {
  [TABLE_NAME.Sets]: ['workoutExerciseId', 'setNo'],
};

export type RowWriteIssue = {
  readonly table: TableName;
  readonly id: string;
  readonly error: string;
};

const isSqlValue = (value: unknown): value is SqlValue =>
  value === null || typeof value === 'string' || typeof value === 'number';

/** Local rows holding the upsert's natural key under another id, unless pending wrote them. */
const evictNaturalKeyHolders = (
  db: LocalDb,
  change: RowChange,
  pending: ReadonlySet<string>,
): void => {
  const fields = NATURAL_KEYS[change.table];
  if (change.op !== ROW_CHANGE_OP.Upsert || fields === undefined) return;
  const row: Readonly<Record<string, unknown>> = change.row;
  const values = fields.map((field) => row[field]).filter(isSqlValue);
  if (values.length !== fields.length) return;
  const { table } = change;
  const key = primaryKeyOf(table);
  const where = fields.map((field) => `${snakeOf(field)} = ?`).join(' AND ');
  const holders = db.all(`SELECT ${key} AS id FROM ${table} WHERE ${where} AND ${key} <> ?`, [
    ...values,
    change.id,
  ]);
  const evicted = holders
    .map((holder) => String(holder.id))
    .filter((id) => !pending.has(touchedKey({ table, id })))
    .map((id): RowChange => ({ table, op: ROW_CHANGE_OP.Delete, id, clientTs: change.clientTs }));
  writeRowChanges(db, evicted);
};

/** Writes each change in its own savepoint, pending rows skipped; returns refused rows. */
export const writeServerRows = (db: LocalDb, changes: readonly RowChange[]): RowWriteIssue[] => {
  const issues: RowWriteIssue[] = [];
  db.transaction(() => {
    const pending = readPendingTouched(db);
    for (const change of changes) {
      if (pending.has(touchedKey(change))) continue;
      try {
        db.transaction(() => {
          evictNaturalKeyHolders(db, change, pending);
          writeRowChanges(db, [change]);
        });
      } catch (error) {
        const detail = error instanceof Error ? error.message : String(error);
        issues.push({ table: change.table, id: change.id, error: detail });
      }
    }
  });
  return issues;
};
