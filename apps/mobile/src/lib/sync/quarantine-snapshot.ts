import { ROW_CHANGE_OP, type RowChange, type StoredRow } from '@tally/shared/commands';
import { PHONE_ONLY_TABLES, TABLE_NAME, type TableName } from '@tally/shared/model';

import { readDraftIds } from '../db/clear-drafts';
import type { LocalDb } from '../db/local-db';
import {
  type OutboxRow,
  type QuarantinedEntry,
  readOutboxRows,
  restoreOutboxRows,
} from '../db/outbox-quarantine';
import { readStoredRows, writeRowChanges } from '../db/write-row-changes';
import { writeServerRows } from '../db/write-server-rows';
import { reportRowIssues, type ReportSyncError } from './report-sync-error';

// What a "Discard" of the quarantine takes away, taken right before it is written: the
// quarantined outbox rows as stored, the server rows they hold, as changes that put each row
// back exactly (delete, then upsert: clocks included) or delete one the phone did not have,
// and the phone-only active-row drafts. Its "Undo" writes the rows back, keeps the drafts of
// now (newer) and puts back a draft the discard took along only where none is (restoreDrafts),
// then queues the outbox rows again, all in one transaction; a row a newer pending command
// holds keeps its value.

export type QuarantineSnapshot = {
  readonly outbox: readonly OutboxRow[];
  readonly rows: readonly RowChange[];
  /** Every active-row draft before the discard, as upserts. */
  readonly drafts: readonly RowChange[];
  /** The latest quarantined command's clientTs: the clock of the restored drafts. */
  readonly clientTs: string;
};

export type RestoreResult = { readonly ok: true } | { readonly ok: false; readonly detail: string };

/**
 * Per server table: touched id → clientTs of the latest quarantined command that wrote it.
 * Phone-only rows (the draft) have no server copy: a discard never asks for them.
 */
export const heldRowsOf = (
  entries: readonly QuarantinedEntry[],
): ReadonlyMap<TableName, ReadonlyMap<string, string>> => {
  const wanted = new Map<TableName, Map<string, string>>();
  for (const entry of entries) {
    for (const { table, id } of entry.touched) {
      if (PHONE_ONLY_TABLES.has(table)) continue;
      const ids = wanted.get(table) ?? new Map<string, string>();
      ids.set(id, entry.clientTs);
      wanted.set(table, ids);
    }
  }
  return wanted;
};

/** Upserts of the stored rows of `ids` (id → clientTs); with `exact`, each after a delete. */
const storedChanges = (
  db: LocalDb,
  table: TableName,
  ids: ReadonlyMap<string, string>,
  exact: boolean,
): RowChange[] => {
  const stored = readStoredRows(db, table, [...ids.keys()]);
  const changes: RowChange[] = [];
  for (const [id, clientTs] of ids) {
    if (exact) changes.push({ table, op: ROW_CHANGE_OP.Delete, id, clientTs });
    const row = stored.get(id);
    // The stored row of `table` read back by its own schema; the cast only joins the union.
    if (row !== undefined)
      changes.push({ table, op: ROW_CHANGE_OP.Upsert, id, row, clientTs } as RowChange);
  }
  return changes;
};

/** Every active-row draft as it is now, as upserts. */
const readDrafts = (db: LocalDb, clientTs: string): RowChange[] =>
  storedChanges(
    db,
    TABLE_NAME.WorkoutDrafts,
    new Map(readDraftIds(db).map((id) => [id, clientTs])),
    false,
  );

/** The local rows, drafts and outbox rows of `entries`, as they are now. */
export const takeSnapshot = (
  db: LocalDb,
  entries: readonly QuarantinedEntry[],
  clientTs: string,
): QuarantineSnapshot => {
  const rows = [...heldRowsOf(entries)].flatMap(([table, ids]) =>
    storedChanges(db, table, ids, true),
  );
  const outbox = readOutboxRows(
    db,
    entries.map((e) => e.commandId),
  );
  return { outbox, rows, drafts: readDrafts(db, clientTs), clientTs };
};

const setIdOf = (draft: RowChange): string =>
  draft.op === ROW_CHANGE_OP.Upsert ? String((draft.row as StoredRow).setId) : '';

/**
 * Puts back each snapshot draft that is gone while its set is there (a discard's server copy
 * is written as delete + upsert, which takes the draft along); a draft present again (a newer
 * active row) stays as it is.
 */
export const restoreDrafts = (db: LocalDb, drafts: readonly RowChange[]): void => {
  const ids = drafts.map((d) => d.id);
  const present = readStoredRows(db, TABLE_NAME.WorkoutDrafts, ids);
  const sets = readStoredRows(db, TABLE_NAME.Sets, drafts.map(setIdOf));
  writeRowChanges(
    db,
    drafts.filter((d) => !present.has(d.id) && sets.has(setIdOf(d))),
  );
};

/** The "Undo" of a discard: rows back, then the quarantined commands. Never throws. */
export const restoreSnapshot = (
  db: LocalDb,
  snapshot: QuarantineSnapshot,
  report: ReportSyncError,
): RestoreResult => {
  try {
    const issues = db.transaction(() => {
      // The drafts of now are newer than the snapshot's: they win, the snapshot's fill gaps.
      const newer = readDrafts(db, snapshot.clientTs);
      // Before the outbox rows return, so they do not hold their own rows against the write.
      const refused = writeServerRows(db, snapshot.rows);
      restoreDrafts(db, newer);
      restoreDrafts(db, snapshot.drafts);
      restoreOutboxRows(db, snapshot.outbox);
      return refused;
    });
    reportRowIssues(report, issues);
    return { ok: true };
  } catch (error) {
    return { ok: false, detail: error instanceof Error ? error.message : String(error) };
  }
};
