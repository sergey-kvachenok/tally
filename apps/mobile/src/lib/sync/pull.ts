import type { ForeignDeps } from './foreign-command';
import { type CommandLogPullDeps, pullCommandLog } from './pull-command-log';
import { pullTables, type TablePullDeps } from './pull-tables';

// Pull on open / foreground / Realtime gap: the server time is read once and bounds every
// select, then other devices' commands are replayed (deletes and discards included), then
// the tables are read, so table rows win on conflicts. Each scope keeps its own bookmark.

export type ServerTimeResult =
  { readonly ok: true; readonly now: string } | { readonly ok: false; readonly detail: string };

export type ReadServerTime = () => Promise<ServerTimeResult>;

export type PullDeps = ForeignDeps &
  Omit<TablePullDeps, 'db'> &
  Omit<CommandLogPullDeps, keyof ForeignDeps> & { readonly serverTime: ReadServerTime };

export type PullResult =
  | {
      readonly ok: true;
      readonly rows: number;
      readonly commands: number;
      /** The server time the pull read up to. */
      readonly lastPullAt: string;
    }
  | { readonly ok: false; readonly detail: string };

/** Never rejects; a failed step keeps the bookmarks of the scopes it did not finish. */
export const pullChanges = async (deps: PullDeps): Promise<PullResult> => {
  try {
    const time = await deps.serverTime();
    if (!time.ok) return time;
    const commands = await pullCommandLog(deps, time.now);
    if (!commands.ok) return commands;
    const tables = await pullTables(deps, time.now);
    if (!tables.ok) return tables;
    return { ok: true, rows: tables.rows, commands: commands.commands, lastPullAt: time.now };
  } catch (error) {
    return { ok: false, detail: error instanceof Error ? error.message : String(error) };
  }
};
