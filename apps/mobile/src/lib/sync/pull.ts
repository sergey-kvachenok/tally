import { pullTables, type TablePullDeps } from './pull-tables';
import { healOutbox } from './report-sync-error';
import { retryDeferred } from './retry-deferred';
import type { SelectByIds } from './supabase-gateway';

// Pull on open / foreground / network back: the pull bound (sync_pull_bound: every row
// stamped before it is committed) is read once and bounds every select, then the tables are
// read, then rows deferred earlier are fetched again by id. Each table keeps its own bookmark.

export type PullBoundResult =
  { readonly ok: true; readonly bound: string } | { readonly ok: false; readonly detail: string };

export type ReadPullBound = () => Promise<PullBoundResult>;

export type PullDeps = TablePullDeps & {
  readonly pullBound: ReadPullBound;
  readonly selectByIds: SelectByIds;
};

export type PullResult =
  | {
      readonly ok: true;
      readonly rows: number;
      /** The bound the pull read up to (exclusive). */
      readonly lastPullAt: string;
    }
  | { readonly ok: false; readonly detail: string };

/** Never rejects; a failed step keeps the bookmarks of the tables it did not finish. */
export const pullChanges = async (deps: PullDeps): Promise<PullResult> => {
  try {
    healOutbox(deps.db, deps.report);
    const read = await deps.pullBound();
    if (!read.ok) return read;
    const tables = await pullTables(deps, read.bound);
    if (!tables.ok) return tables;
    const deferred = await retryDeferred(deps);
    if (!deferred.ok) return deferred;
    return { ok: true, rows: tables.rows, lastPullAt: read.bound };
  } catch (error) {
    return { ok: false, detail: error instanceof Error ? error.message : String(error) };
  }
};
