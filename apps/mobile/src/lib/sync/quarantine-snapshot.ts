import { ROW_CHANGE_OP, type RowChange } from '@tally/shared/commands';
import type { TableName } from '@tally/shared/model';

import type { LocalDb } from '../db/local-db';
import {
  type OutboxRow,
  type QuarantinedEntry,
  readOutboxRows,
  restoreOutboxRows,
} from '../db/outbox-quarantine';
import { readStoredRows } from '../db/write-row-changes';
import { writeServerRows } from '../db/write-server-rows';
import { reportRowIssues, type ReportSyncError } from './report-sync-error';

// What a "Discard" of the quarantine takes away, taken right before it is written: the
// quarantined outbox rows as stored, the server rows they hold, as changes that put each row
// back exactly (delete, then upsert: clocks included) or delete one the phone did not have.
// Its "Undo" writes the rows back, then queues the outbox rows again, all in one transaction;
// a row a newer pending command holds keeps its value.

export type QuarantineSnapshot = {
  readonly outbox: readonly OutboxRow[];
  readonly rows: readonly RowChange[];
};

export type RestoreResult = { readonly ok: true } | { readonly ok: false; readonly detail: string };

/** Per table: touched id → clientTs of the latest quarantined command that wrote it. */
export const heldRowsOf = (
  entries: readonly QuarantinedEntry[],
): ReadonlyMap<TableName, ReadonlyMap<string, string>> => {
  const wanted = new Map<TableName, Map<string, string>>();
  for (const entry of entries) {
    for (const { table, id } of entry.touched) {
      const ids = wanted.get(table) ?? new Map<string, string>();
      ids.set(id, entry.clientTs);
      wanted.set(table, ids);
    }
  }
  return wanted;
};

/** Per row of `ids` (id → clientTs): a delete, then an upsert of the stored row if any. */
const storedChanges = (
  db: LocalDb,
  table: TableName,
  ids: ReadonlyMap<string, string>,
): RowChange[] => {
  const stored = readStoredRows(db, table, [...ids.keys()]);
  const changes: RowChange[] = [];
  for (const [id, clientTs] of ids) {
    changes.push({ table, op: ROW_CHANGE_OP.Delete, id, clientTs });
    const row = stored.get(id);
    // The stored row of `table` read back by its own schema; the cast only joins the union.
    if (row !== undefined)
      changes.push({ table, op: ROW_CHANGE_OP.Upsert, id, row, clientTs } as RowChange);
  }
  return changes;
};

/** The local rows and outbox rows of `entries`, as they are now. */
export const takeSnapshot = (
  db: LocalDb,
  entries: readonly QuarantinedEntry[],
): QuarantineSnapshot => {
  const rows = [...heldRowsOf(entries)].flatMap(([table, ids]) => storedChanges(db, table, ids));
  const outbox = readOutboxRows(
    db,
    entries.map((e) => e.commandId),
  );
  return { outbox, rows };
};

/** The "Undo" of a discard: rows back, then the quarantined commands. Never throws. */
export const restoreSnapshot = (
  db: LocalDb,
  snapshot: QuarantineSnapshot,
  report: ReportSyncError,
): RestoreResult => {
  try {
    const issues = db.transaction(() => {
      // Before the outbox rows return, so they do not hold their own rows against the write.
      const refused = writeServerRows(db, snapshot.rows);
      restoreOutboxRows(db, snapshot.outbox);
      return refused;
    });
    reportRowIssues(report, issues);
    return { ok: true };
  } catch (error) {
    return { ok: false, detail: error instanceof Error ? error.message : String(error) };
  }
};
