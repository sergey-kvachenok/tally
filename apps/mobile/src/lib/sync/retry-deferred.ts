import type { RowChange } from '@tally/shared/commands';
import type { TableName } from '@tally/shared/model';

import type { LocalDb } from '../db/local-db';
import { readHeldTouched } from '../db/outbox';
import { markUnreadableReported, readDeferredRows } from '../db/pull-deferred';
import { writeServerRows } from '../db/write-server-rows';
import { reportRowIssues, type ReportSyncError, SYNC_ERROR_KIND } from './report-sync-error';
import { serverCopies, type ServerCopiesDeps } from './server-copies';

// Deferred server rows (pull-deferred.ts) fetched again by id and written through the same
// writer: a row now writable leaves the list, one still held by an outbox command (pending or
// quarantined) stays, one the server no longer has is deleted locally. A copy the phone
// cannot read stays deferred and is reported once. Runs after every pull and every flush.

export type RetryDeferredDeps = Pick<ServerCopiesDeps, 'selectByIds'> & {
  readonly db: LocalDb;
  readonly report: ReportSyncError;
};

export type RetryDeferredResult =
  /** written: deferred rows now written (or deleted) locally. */
  { readonly ok: true; readonly written: number } | { readonly ok: false; readonly detail: string };

const byTable = (db: LocalDb): ReadonlyMap<TableName, Map<string, string>> => {
  const grouped = new Map<TableName, Map<string, string>>();
  for (const { table, id, clientTs } of readDeferredRows(db)) {
    const ids = grouped.get(table) ?? new Map<string, string>();
    ids.set(id, clientTs);
    grouped.set(table, ids);
  }
  return grouped;
};

/** Never rejects. */
export const retryDeferred = async (deps: RetryDeferredDeps): Promise<RetryDeferredResult> => {
  try {
    const { db, report } = deps;
    const onUnreadable = (table: TableName, id: string, detail: string): void => {
      if (markUnreadableReported(db, { table, id })) report(SYNC_ERROR_KIND.UnreadableRow, detail);
    };
    const before = readDeferredRows(db).length;
    const held = readHeldTouched(db);
    const changes: RowChange[] = [];
    for (const [table, ids] of byTable(db)) {
      const copies = await serverCopies(
        { selectByIds: deps.selectByIds, onUnreadable },
        table,
        ids,
      );
      if (typeof copies === 'string') return { ok: false, detail: copies };
      changes.push(...copies);
    }
    if (changes.length > 0) reportRowIssues(report, writeServerRows(db, changes, held));
    return { ok: true, written: Math.max(0, before - readDeferredRows(db).length) };
  } catch (error) {
    return { ok: false, detail: error instanceof Error ? error.message : String(error) };
  }
};
