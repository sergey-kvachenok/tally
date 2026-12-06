import type { RowChange } from '@tally/shared/commands';
import type { TableName } from '@tally/shared/model';

import type { LocalDb } from '../db/local-db';
import { readPendingTouched } from '../db/outbox';
import { MIRRORED_TABLES, primaryKeyOf } from '../db/table-schemas';
import { writeServerRows } from '../db/write-server-rows';
import { readPullBookmark, writePullBookmark } from './pull-bookmarks';
import {
  cursorFrom,
  type PageWindow,
  type PullCursor,
  readAllPages,
  type SelectResult,
} from './pull-pages';
import { reportRowIssues, type ReportSyncError, SYNC_ERROR_KIND } from './report-sync-error';
import { serverRowChange } from './server-row';

// The table half of a pull: per mirrored table (parent first), every row after the table's
// bookmark in (updated_at, key) order and before the pull bound, written through
// writeServerRows with the new bookmark (the last row read) in one transaction. An unreadable
// row is reported and skipped; a failed select stops the pull and keeps that bookmark.

/** One page of `table` ordered by (updated_at, primary key). */
export type SelectTablePage = (table: TableName, window: PageWindow) => Promise<SelectResult>;

export type TablePullDeps = {
  readonly db: LocalDb;
  readonly selectTablePage: SelectTablePage;
  readonly report: ReportSyncError;
  readonly pageSize: number;
};

type Read = { readonly changes: RowChange[]; readonly last: PullCursor | null };

const UPDATED_AT = 'updated_at';

const readTable = async (
  deps: TablePullDeps,
  table: TableName,
  before: string,
): Promise<Read | string> => {
  const after = readPullBookmark(deps.db, table);
  const cursorOf = cursorFrom(UPDATED_AT, primaryKeyOf(table));
  const select = (window: PageWindow) => deps.selectTablePage(table, window);
  const result = await readAllPages(select, { after, before, limit: deps.pageSize }, cursorOf);
  if (!result.ok) return result.detail;
  const changes: RowChange[] = [];
  for (const raw of result.rows) {
    const row = serverRowChange(table, raw);
    if (row.ok) changes.push(row.change);
    else deps.report(SYNC_ERROR_KIND.UnreadableRow, row.detail);
  }
  const lastRow = result.rows.at(-1);
  return { changes, last: lastRow === undefined ? null : cursorOf(lastRow) };
};

export type TablePullResult =
  { readonly ok: true; readonly rows: number } | { readonly ok: false; readonly detail: string };

export const pullTables = async (deps: TablePullDeps, before: string): Promise<TablePullResult> => {
  let rows = 0;
  for (const table of MIRRORED_TABLES) {
    // Rows pending commands hold now stay held even if a flush confirms them meanwhile.
    const held = readPendingTouched(deps.db);
    const read = await readTable(deps, table, before);
    if (typeof read === 'string') return { ok: false, detail: read };
    const issues = deps.db.transaction(() => {
      const refused = writeServerRows(deps.db, read.changes, held);
      if (read.last !== null) writePullBookmark(deps.db, table, read.last);
      return refused;
    });
    reportRowIssues(deps.report, issues);
    rows += read.changes.length;
  }
  return { ok: true, rows };
};
