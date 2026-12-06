import { z } from 'zod';

import { COMMAND_LOG_TABLE } from './constants';
import { applyForeignCommand, type ForeignDeps, FOREIGN_OUTCOME } from './foreign-command';
import { readPullBookmark, writePullBookmark } from './pull-bookmarks';
import { FIRST_KEY } from './pull-bookmarks';
import { cursorFrom, type PageWindow, readAllPages, type SelectResult } from './pull-pages';
import { type ReportSyncError, SYNC_ERROR_KIND } from './report-sync-error';

// The command half of a pull, run before the tables: applied commands of the user's other
// devices after the command-log bookmark and before the pull bound, each through
// the Realtime path (applyForeignCommand), so a delete or a discard reaches a phone that
// missed Realtime. A command the local applier refuses is skipped and reported. A first pull
// (no bookmark at all) replays nothing: the table pull brings the whole state.

/** One page of other devices' applied command_log rows, ordered by (applied_at, command_id). */
export type SelectForeignCommands = (deviceId: string, window: PageWindow) => Promise<SelectResult>;

export type CommandLogPullDeps = ForeignDeps & {
  readonly selectForeignCommands: SelectForeignCommands;
  readonly report: ReportSyncError;
  readonly pageSize: number;
  /** Commands Realtime already applied in this process: not applied twice. */
  readonly alreadyApplied: (commandId: string) => boolean;
};

const logRowSchema = z.object({ command_id: z.string() });

export type CommandLogPullResult =
  | { readonly ok: true; readonly commands: number }
  | { readonly ok: false; readonly detail: string };

const replay = (
  deps: CommandLogPullDeps,
  raw: Readonly<Record<string, unknown>>,
  commandId: string | null,
): void => {
  if (commandId !== null && deps.alreadyApplied(commandId)) return;
  if (applyForeignCommand(deps, raw) === FOREIGN_OUTCOME.NeedsPull) {
    const id = commandId ?? 'unreadable row';
    deps.report(SYNC_ERROR_KIND.ForeignCommand, `${id}: not applicable here, skipped`);
  }
};

const cursorOf = cursorFrom('applied_at', 'command_id');

export const pullCommandLog = async (
  deps: CommandLogPullDeps,
  before: string,
): Promise<CommandLogPullResult> => {
  const after = readPullBookmark(deps.db, COMMAND_LOG_TABLE);
  if (after === null) {
    writePullBookmark(deps.db, COMMAND_LOG_TABLE, { at: before, key: FIRST_KEY });
    return { ok: true, commands: 0 };
  }
  const select = (window: PageWindow) => deps.selectForeignCommands(deps.deviceId, window);
  const result = await readAllPages(select, { after, before, limit: deps.pageSize }, cursorOf);
  if (!result.ok) return result;
  for (const raw of result.rows) {
    const row = logRowSchema.safeParse(raw);
    replay(deps, raw, row.success ? row.data.command_id : null);
  }
  const lastRow = result.rows.at(-1);
  const last = lastRow === undefined ? null : cursorOf(lastRow);
  if (last !== null) writePullBookmark(deps.db, COMMAND_LOG_TABLE, last);
  return { ok: true, commands: result.rows.length };
};
