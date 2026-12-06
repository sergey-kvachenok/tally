import { z } from 'zod';

import { countPending } from '../db/outbox';
import { createSqliteReadModel } from '../db/sqlite-read-model';
import { patchSync, projectInto } from '../store/store-writes';
import { PULL_PAGE_SIZE } from './constants';
import { applyForeignCommand, FOREIGN_OUTCOME } from './foreign-command';
import { joinRunning } from './join-running';
import { pullChanges, type PullResult } from './pull';
import { type ReportSyncError, SYNC_ERROR_KIND } from './report-sync-error';
import type { SyncEngineDeps } from './sync-engine-deps';

// The engine's pull and Realtime handler. Pull runs only online with no normal command
// waiting (so it never shows older server values over them), one at a time. Commands
// Realtime applied are remembered so the pull's command-log replay skips them.

export type EnginePull = {
  readonly pull: () => Promise<PullResult | null>;
  /** A Realtime command_log insert of another device. */
  readonly onForeignRecord: (record: unknown) => void;
};

const commandIdSchema = z.object({ command_id: z.string() });

export const createEnginePull = (
  deps: SyncEngineDeps,
  isOnline: () => boolean,
  report: ReportSyncError,
): EnginePull => {
  const appliedByRealtime = new Set<string>();
  const run = joinRunning(async (): Promise<PullResult> => {
    const result = await pullChanges({
      ...deps,
      pullBound: deps.gateway.pullBound,
      selectByIds: deps.gateway.selectByIds,
      selectTablePage: deps.gateway.selectTablePage,
      selectForeignCommands: deps.gateway.selectForeignCommands,
      report,
      pageSize: PULL_PAGE_SIZE,
      alreadyApplied: (commandId) => appliedByRealtime.has(commandId),
    });
    if (!result.ok) {
      report(SYNC_ERROR_KIND.Pull, result.detail);
      return result;
    }
    projectInto(deps.store, createSqliteReadModel(deps.db, deps.userId));
    patchSync(deps.store, { lastPullAt: result.lastPullAt });
    return result;
  });
  const pull = (): Promise<PullResult | null> =>
    !isOnline() || countPending(deps.db).normal > 0 ? Promise.resolve(null) : run();
  const onForeignRecord = (record: unknown): void => {
    const outcome = applyForeignCommand(deps, record);
    const row = commandIdSchema.safeParse(record);
    if (outcome === FOREIGN_OUTCOME.Applied && row.success) {
      appliedByRealtime.add(row.data.command_id);
    }
    if (outcome === FOREIGN_OUTCOME.NeedsPull) void pull();
  };
  return { pull, onForeignRecord };
};
