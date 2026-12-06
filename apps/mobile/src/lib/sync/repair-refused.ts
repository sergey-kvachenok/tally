import type { RowChange } from '@tally/shared/commands';
import type { TableName } from '@tally/shared/model';

import type { LocalDb } from '../db/local-db';
import {
  readPendingTouched,
  readRefusedEntries,
  type RefusedEntry,
  removeFromOutbox,
} from '../db/outbox';
import { writeServerRows } from '../db/write-server-rows';
import {
  healOutbox,
  reportRowIssues,
  type ReportSyncError,
  SYNC_ERROR_KIND,
} from './report-sync-error';
import { serverCopies } from './server-copies';
import type { SelectByIds } from './supabase-gateway';

// A refused command keeps nothing of its optimistic apply: every row it wrote locally is
// replaced by the server's copy (deleted when the server has none). Rows a still-pending
// command wrote are deferred; they are fetched again once no pending command holds them.
// Only after the repair is written does the refusal leave the outbox and get reported.

export type RepairDeps = {
  readonly db: LocalDb;
  readonly selectByIds: SelectByIds;
  /** Once per refused command, after its rows were repaired. */
  readonly onRepaired: (entry: RefusedEntry) => void;
  /** An unreadable server row or a row SQLite refused: left as it is locally, reported. */
  readonly report: ReportSyncError;
};

export type RepairResult =
  | { readonly ok: true; readonly repaired: number }
  | { readonly ok: false; readonly detail: string };

type Wanted = Map<TableName, Map<string, string>>;

/** Per table: touched id → clientTs of the latest refusal that wrote it. */
const wantedRows = (entries: readonly RefusedEntry[]): Wanted => {
  const wanted: Wanted = new Map();
  for (const entry of entries) {
    for (const { table, id } of entry.touched) {
      const ids = wanted.get(table) ?? new Map<string, string>();
      ids.set(id, entry.clientTs);
      wanted.set(table, ids);
    }
  }
  return wanted;
};

/** Repairs every refused entry of the outbox. Never rejects. */
export const repairRefused = async (deps: RepairDeps): Promise<RepairResult> => {
  try {
    healOutbox(deps.db, deps.report);
    const onUnreadable = (_table: TableName, _id: string, detail: string): void => {
      deps.report(SYNC_ERROR_KIND.UnreadableRow, detail);
    };
    const entries = readRefusedEntries(deps.db);
    if (entries.length === 0) return { ok: true, repaired: 0 };
    const held = readPendingTouched(deps.db);
    const changes: RowChange[] = [];
    for (const [table, ids] of wantedRows(entries)) {
      const copies = await serverCopies(
        { selectByIds: deps.selectByIds, onUnreadable },
        table,
        ids,
      );
      if (typeof copies === 'string') return { ok: false, detail: copies };
      changes.push(...copies);
    }
    const issues = deps.db.transaction(() => {
      // Rows a pending command wrote (before or during the selects) are skipped by the writer.
      const refused = writeServerRows(deps.db, changes, held);
      removeFromOutbox(
        deps.db,
        entries.map((e) => e.commandId),
      );
      return refused;
    });
    reportRowIssues(deps.report, issues);
    entries.forEach(deps.onRepaired);
    return { ok: true, repaired: entries.length };
  } catch (error) {
    return { ok: false, detail: error instanceof Error ? error.message : String(error) };
  }
};
