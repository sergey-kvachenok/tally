import type { RowChange } from '@tally/shared/commands';
import type { TableName } from '@tally/shared/model';

import type { LocalDb } from './local-db';
import { readHeldTouched } from './outbox';
import { clearDeferred, deferRow } from './pull-deferred';
import { touchedKey } from './touched-rows';
import { writeRowChanges } from './write-row-changes';

// Server rows (pull, the deferred retry, a discard of the refused commands and its "Undo") into
// the mirror, one row at a time inside one transaction: a row SQLite refuses is skipped and
// returned as an issue for the caller to report (once), never a rollback of the whole batch.
// A row an outbox command wrote (pending or refused) is never overwritten (read inside
// the transaction). Every row not written is deferred (pull-deferred.ts) and fetched again
// later; a written row leaves the deferred list.

export type RowWriteIssue = {
  readonly table: TableName;
  readonly id: string;
  readonly error: string;
};

/** One change in its own savepoint; the SQLite error when it was refused. */
const writeOne = (db: LocalDb, change: RowChange): string | null => {
  try {
    db.transaction(() => {
      writeRowChanges(db, [change]);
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
      else outcome.error = writeOne(db, change) ?? outcome.error;
    }
    return settleDeferrals(db, outcomes);
  });
