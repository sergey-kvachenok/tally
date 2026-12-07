import { ROW_CHANGE_OP, type RowChange } from '@tally/shared/commands';
import { TABLE_NAME, type TableName } from '@tally/shared/model';

import type { LocalDb, SqlValue } from './local-db';
import { clearDraftsOfDeleted } from './clear-drafts';
import { readHeldTouched } from './outbox';
import { clearDeferred, deferRow } from './pull-deferred';
import { snakeOf } from './row-mapper';
import { primaryKeyOf } from './table-schemas';
import { touchedKey } from './touched-rows';
import { writeRowChanges } from './write-row-changes';

// Server rows (pull, the deferred retry, a discard of the quarantine and its "Undo") into
// the mirror, one row at a time inside one transaction: a row SQLite refuses is skipped and
// returned as an issue for the caller to report (once), never a rollback of the whole batch.
// A row an outbox command wrote (pending or quarantined) is never overwritten (read inside
// the transaction). Every row not written is deferred (pull-deferred.ts) and fetched again
// later; a written row leaves the deferred list. A server row wins a natural-key clash with a
// local row of another id (e.g. set 4 made on both phones), unless an outbox command wrote it.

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

/** Local rows holding the upsert's natural key under another id, unless the outbox holds them. */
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

/** One change in its own savepoint; the SQLite error when it was refused. */
const writeOne = (db: LocalDb, change: RowChange, pending: ReadonlySet<string>): string | null => {
  try {
    db.transaction(() => {
      evictNaturalKeyHolders(db, change, pending);
      writeRowChanges(db, [change]);
      clearDraftsOfDeleted(db, [change]);
    });
    return null;
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
};

/** Per row: the change that names it, and why it was not written (null = written). */
type Outcome = { change: RowChange; error: string | null; held: boolean };

/** A row with every change written leaves the deferred list; any other is deferred. */
const settleDeferrals = (db: LocalDb, outcomes: ReadonlyMap<string, Outcome>): RowWriteIssue[] => {
  const issues: RowWriteIssue[] = [];
  for (const { change, error, held } of outcomes.values()) {
    const { table, id, clientTs } = change;
    if (error === null && !held) clearDeferred(db, change);
    else if (deferRow(db, { table, id, clientTs }) && error !== null) {
      issues.push({ table, id, error });
    }
  }
  return issues;
};

/**
 * Writes each change; returns rows SQLite refused that were not deferred before. `heldBefore`:
 * rows outbox commands held when the caller fetched the copies; a command confirmed since
 * (the server copy may predate it) keeps its rows deferred for the next fetch.
 */
export const writeServerRows = (
  db: LocalDb,
  changes: readonly RowChange[],
  heldBefore: ReadonlySet<string> = new Set(),
): RowWriteIssue[] =>
  db.transaction(() => {
    const pending = new Set([...readHeldTouched(db), ...heldBefore]);
    const outcomes = new Map<string, Outcome>();
    for (const change of changes) {
      const key = touchedKey(change);
      const outcome = outcomes.get(key) ?? { change, error: null, held: false };
      outcomes.set(key, outcome);
      if (pending.has(key)) outcome.held = true;
      else outcome.error = writeOne(db, change, pending) ?? outcome.error;
    }
    return settleDeferrals(db, outcomes);
  });
