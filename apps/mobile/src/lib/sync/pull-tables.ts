import type { RowChange } from '@tally/shared/commands';
import type { TableName } from '@tally/shared/model';

import type { LocalDb } from '../db/local-db';
import { MIRRORED_TABLES } from '../db/table-schemas';
import { writeServerRows } from '../db/write-server-rows';
import { readPullBookmark, writePullBookmark } from './pull-bookmarks';
import { type PageWindow, readAllPages, type SelectResult } from './pull-pages';
import { reportRowIssues, type ReportSyncError, SYNC_ERROR_KIND } from './report-sync-error';
import { serverRowChange } from './server-row';

// The table half of a pull: per mirrored table (parent first), every row with
// bookmark < updated_at <= the pull's server time, written through writeServerRows with the
// table's new bookmark (its last row's updated_at) in one transaction. An unreadable row is
// reported and skipped; a failed select stops the pull and keeps that table's bookmark.

/** One page of `table` ordered by (updated_at, primary key). */
export type SelectTablePage = (table: TableName, window: PageWindow) => Promise<SelectResult>;

export type TablePullDeps = {
  readonly db: LocalDb;
  readonly selectTablePage: SelectTablePage;
  readonly report: ReportSyncError;
  readonly pageSize: number;
};

type Read = { readonly changes: RowChange[]; readonly last: string | null };

const readTable = async (
  deps: TablePullDeps,
  table: TableName,
  until: string,
): Promise<Read | string> => {
  const after = readPullBookmark(deps.db, table);
  const select = (window: PageWindow) => deps.selectTablePage(table, window);
  const result = await readAllPages(select, after, until, deps.pageSize);
  if (!result.ok) return result.detail;
  const changes: RowChange[] = [];
  let last: string | null = null;
  for (const raw of result.rows) {
    const row = serverRowChange(table, raw);
    if (row.ok) changes.push(row.change);
    else deps.report(SYNC_ERROR_KIND.UnreadableRow, row.detail);
    if (typeof raw.updated_at === 'string') last = raw.updated_at;
  }
  return { changes, last };
};

export type TablePullResult =
  { readonly ok: true; readonly rows: number } | { readonly ok: false; readonly detail: string };

export const pullTables = async (deps: TablePullDeps, until: string): Promise<TablePullResult> => {
  let rows = 0;
  for (const table of MIRRORED_TABLES) {
    const read = await readTable(deps, table, until);
    if (typeof read === 'string') return { ok: false, detail: read };
    const issues = deps.db.transaction(() => {
      const refused = writeServerRows(deps.db, read.changes);
      if (read.last !== null) writePullBookmark(deps.db, table, read.last);
      return refused;
    });
    reportRowIssues(deps.report, issues);
    rows += read.changes.length;
  }
  return { ok: true, rows };
};
