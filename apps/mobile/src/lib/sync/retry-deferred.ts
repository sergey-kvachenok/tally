import type { RowChange } from '@tally/shared/commands';
import type { TableName } from '@tally/shared/model';

import type { LocalDb } from '../db/local-db';
import { readDeferredRows } from '../db/pull-deferred';
import { writeServerRows } from '../db/write-server-rows';
import { reportRowIssues } from './report-sync-error';
import { serverCopies, type ServerCopiesDeps } from './server-copies';

// Deferred server rows (pull-deferred.ts) fetched again by id and written through the same
// writer: a row now writable leaves the list, one still held by a pending command stays, one
// the server no longer has is deleted locally. Runs after every pull and every flush.

export type RetryDeferredDeps = ServerCopiesDeps & { readonly db: LocalDb };

export type RetryDeferredResult =
  { readonly ok: true; readonly retried: number } | { readonly ok: false; readonly detail: string };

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
    const changes: RowChange[] = [];
    let retried = 0;
    for (const [table, ids] of byTable(deps.db)) {
      const copies = await serverCopies(deps, table, ids);
      if (typeof copies === 'string') return { ok: false, detail: copies };
      changes.push(...copies);
      retried += ids.size;
    }
    if (changes.length > 0) reportRowIssues(deps.report, writeServerRows(deps.db, changes));
    return { ok: true, retried };
  } catch (error) {
    return { ok: false, detail: error instanceof Error ? error.message : String(error) };
  }
};
