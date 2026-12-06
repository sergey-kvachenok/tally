import type { ForeignDeps } from './foreign-command';
import { type CommandLogPullDeps, pullCommandLog } from './pull-command-log';
import { pullTables, type TablePullDeps } from './pull-tables';
import { healOutbox } from './report-sync-error';
import { retryDeferred } from './retry-deferred';
import type { SelectByIds } from './supabase-gateway';

// Pull on open / foreground / Realtime gap: the pull bound (sync_pull_bound: every row
// stamped before it is committed) is read once and bounds every select, then other devices'
// commands are replayed (deletes and discards included), then the tables are read, so table
// rows win on conflicts, then rows deferred earlier are fetched again by id. Each scope keeps
// its own bookmark.

export type PullBoundResult =
  { readonly ok: true; readonly bound: string } | { readonly ok: false; readonly detail: string };

export type ReadPullBound = () => Promise<PullBoundResult>;

export type PullDeps = ForeignDeps &
  Omit<TablePullDeps, 'db'> &
  Omit<CommandLogPullDeps, keyof ForeignDeps> & {
    readonly pullBound: ReadPullBound;
    readonly selectByIds: SelectByIds;
  };

export type PullResult =
  | {
      readonly ok: true;
      readonly rows: number;
      readonly commands: number;
      /** The bound the pull read up to (exclusive). */
      readonly lastPullAt: string;
    }
  | { readonly ok: false; readonly detail: string };

/** Never rejects; a failed step keeps the bookmarks of the scopes it did not finish. */
export const pullChanges = async (deps: PullDeps): Promise<PullResult> => {
  try {
    healOutbox(deps.db, deps.report);
    const read = await deps.pullBound();
    if (!read.ok) return read;
    const commands = await pullCommandLog(deps, read.bound);
    if (!commands.ok) return commands;
    const tables = await pullTables(deps, read.bound);
    if (!tables.ok) return tables;
    const deferred = await retryDeferred(deps);
    if (!deferred.ok) return deferred;
    return { ok: true, rows: tables.rows, commands: commands.commands, lastPullAt: read.bound };
  } catch (error) {
    return { ok: false, detail: error instanceof Error ? error.message : String(error) };
  }
};
