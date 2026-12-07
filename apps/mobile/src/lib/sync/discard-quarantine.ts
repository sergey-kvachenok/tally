import type { RowChange } from '@tally/shared/commands';
import type { TableName } from '@tally/shared/model';

import type { LocalDb } from '../db/local-db';
import { HELD_BY, readHeldTouched, removeFromOutbox } from '../db/outbox';
import { readQuarantined } from '../db/outbox-quarantine';
import { writeServerRows } from '../db/write-server-rows';
import {
  healOutbox,
  reportRowIssues,
  type ReportSyncError,
  SYNC_ERROR_KIND,
} from './report-sync-error';
import {
  heldRowsOf,
  type QuarantineSnapshot,
  restoreDrafts,
  takeSnapshot,
} from './quarantine-snapshot';
import { serverCopies } from './server-copies';
import type { SelectByIds } from './supabase-gateway';

// "Discard" of the not-saved commands, only on the user's tap: every server row a quarantined
// command wrote is replaced by the server's copy (deleted when the server has none), except
// rows a still-pending command wrote (deferred, fetched again later), and the quarantined
// commands leave the outbox, in one transaction. The phone-only active-row draft is never
// fetched: it stays while its set is there, goes with a set the discard deletes, and "Undo"
// brings it back. What it took is returned as a snapshot for
// the "Undo" (quarantine-snapshot.ts). Without the server's copies nothing changes.

export type DiscardDeps = {
  readonly db: LocalDb;
  readonly selectByIds: SelectByIds;
  /** An unreadable server row or a row SQLite refused: left as it is locally, reported. */
  readonly report: ReportSyncError;
};

export type DiscardResult =
  | { readonly ok: true; readonly discarded: number; readonly snapshot: QuarantineSnapshot }
  | { readonly ok: false; readonly detail: string };

const EMPTY: QuarantineSnapshot = { outbox: [], rows: [], drafts: [], clientTs: '' };

/** Discards every quarantined command. Never rejects. */
export const discardQuarantine = async (deps: DiscardDeps): Promise<DiscardResult> => {
  try {
    healOutbox(deps.db, deps.report);
    const onUnreadable = (_table: TableName, _id: string, detail: string): void => {
      deps.report(SYNC_ERROR_KIND.UnreadableRow, detail);
    };
    const entries = readQuarantined(deps.db);
    if (entries.length === 0) return { ok: true, discarded: 0, snapshot: EMPTY };
    const held = readHeldTouched(deps.db, HELD_BY.Sendable);
    const changes: RowChange[] = [];
    for (const [table, ids] of heldRowsOf(entries)) {
      const copies = await serverCopies(
        { selectByIds: deps.selectByIds, onUnreadable },
        table,
        ids,
      );
      if (typeof copies === 'string') return { ok: false, detail: copies };
      changes.push(...copies);
    }
    const { snapshot, issues } = deps.db.transaction(() => {
      const taken = takeSnapshot(deps.db, entries, entries.at(-1)?.clientTs ?? '');
      removeFromOutbox(
        deps.db,
        entries.map((e) => e.commandId),
      );
      // Rows a pending command wrote (before or during the selects) are skipped by the writer.
      const issues = writeServerRows(deps.db, changes, held);
      restoreDrafts(deps.db, taken.drafts);
      return { snapshot: taken, issues };
    });
    reportRowIssues(deps.report, issues);
    return { ok: true, discarded: entries.length, snapshot };
  } catch (error) {
    return { ok: false, detail: error instanceof Error ? error.message : String(error) };
  }
};
