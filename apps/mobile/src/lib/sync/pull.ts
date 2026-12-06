import type { RowChange } from '@tally/shared/commands';
import type { TableName } from '@tally/shared/model';

import type { LocalDb } from '../db/local-db';
import { readSyncMeta, SYNC_META_KEY, writeSyncMeta } from '../db/sync-meta';
import { MIRRORED_TABLES } from '../db/table-schemas';
import { type RowWriteIssue, writeServerRows } from '../db/write-server-rows';
import { serverRowChange } from './server-row';

// Pull on open / foreground: rows changed on the server since the bookmark, written through
// the same writer (LWW) as local commands; the bookmark moves to the newest updated_at seen.

export type SelectResult =
  | { readonly ok: true; readonly rows: readonly Readonly<Record<string, unknown>>[] }
  | { readonly ok: false; readonly detail: string };

/** Rows of `table` with updated_at > since (all rows when since is null). */
export type SelectSince = (table: TableName, since: string | null) => Promise<SelectResult>;

export type PullResult =
  | {
      readonly ok: true;
      readonly rows: number;
      readonly lastPullAt: string | null;
      /** Rows SQLite refused; skipped, the rest of the pull stands. */
      readonly issues: readonly RowWriteIssue[];
    }
  | { readonly ok: false; readonly detail: string };

const laterOf = (a: string | null, b: string | null): string | null => {
  if (a === null) return b;
  if (b === null) return a;
  return Date.parse(b) > Date.parse(a) ? b : a;
};

type Collected = { changes: RowChange[]; newest: string | null };

const collect = async (select: SelectSince, since: string | null): Promise<Collected | string> => {
  const collected: Collected = { changes: [], newest: since };
  for (const table of MIRRORED_TABLES) {
    const result = await select(table, since);
    if (!result.ok) return result.detail;
    for (const raw of result.rows) {
      const row = serverRowChange(table, raw);
      if (!row.ok) return row.detail;
      collected.changes.push(row.change);
      collected.newest = laterOf(collected.newest, row.updatedAt);
    }
  }
  return collected;
};

/** Never rejects; a failed select or an unreadable row leaves the bookmark where it was. */
export const pullChanges = async (db: LocalDb, select: SelectSince): Promise<PullResult> => {
  try {
    const since = readSyncMeta(db, SYNC_META_KEY.LastPullAt);
    const collected = await collect(select, since);
    if (typeof collected === 'string') return { ok: false, detail: collected };
    const { changes, newest } = collected;
    const issues = db.transaction(() => {
      const refused = writeServerRows(db, changes);
      if (newest !== null) writeSyncMeta(db, SYNC_META_KEY.LastPullAt, newest);
      return refused;
    });
    return { ok: true, rows: changes.length, lastPullAt: newest, issues };
  } catch (error) {
    return { ok: false, detail: error instanceof Error ? error.message : String(error) };
  }
};
