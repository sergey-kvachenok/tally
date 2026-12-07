import { z } from 'zod';

import { markForeignApplied } from '../db/applied-foreign';
import { countPending } from '../db/outbox';
import { createSqliteReadModel } from '../db/sqlite-read-model';
import { patchSync, projectInto } from '../store/store-writes';
import { PULL_BOUND_LAG_WARN_MS, PULL_PAGE_SIZE } from './constants';
import { applyForeignCommand, FOREIGN_OUTCOME } from './foreign-command';
import { joinRunning } from './join-running';
import { pullChanges, type PullResult } from './pull';
import { isNoSession } from './session-gateway';
import { type ReportSyncError, SYNC_ERROR_KIND } from './report-sync-error';
import type { SyncEngineDeps } from './sync-engine-deps';

// The engine's pull and Realtime handler. Pull runs only online with the session active and
// no normal command waiting (so it never shows older server values over them), one at a time. Commands
// Realtime applied are recorded (applied_foreign) so the command-log replay skips them.

export type EnginePull = {
  readonly pull: () => Promise<PullResult | null>;
  /** A Realtime command_log insert of another device. */
  readonly onForeignRecord: (record: unknown) => void;
};

const appliedRowSchema = z.object({ command_id: z.string(), applied_at: z.string() });

/** A bound far behind the phone's clock means a transaction holds it back: say so. */
const reportBoundLag = (deps: SyncEngineDeps, report: ReportSyncError, bound: string): void => {
  const lagMs = deps.clock().getTime() - Date.parse(bound);
  if (lagMs > PULL_BOUND_LAG_WARN_MS) {
    report(
      SYNC_ERROR_KIND.PullBoundLag,
      `the pull bound ${bound} trails the clock by ${String(lagMs)} ms`,
    );
  }
};

export const createEnginePull = (
  deps: SyncEngineDeps,
  canPull: () => boolean,
  report: ReportSyncError,
): EnginePull => {
  const run = joinRunning(async (): Promise<PullResult> => {
    const result = await pullChanges({
      ...deps,
      pullBound: deps.gateway.pullBound,
      selectByIds: deps.gateway.selectByIds,
      selectTablePage: deps.gateway.selectTablePage,
      selectForeignCommands: deps.gateway.selectForeignCommands,
      report,
      pageSize: PULL_PAGE_SIZE,
    });
    if (!result.ok) {
      // A pull refused for want of the session is the gate's condition, reported there.
      if (!isNoSession(result.detail)) report(SYNC_ERROR_KIND.Pull, result.detail);
      return result;
    }
    projectInto(deps.store, createSqliteReadModel(deps.db, deps.userId), { history: true });
    patchSync(deps.store, { lastPullAt: result.lastPullAt });
    reportBoundLag(deps, report, result.lastPullAt);
    return result;
  });
  const pull = (): Promise<PullResult | null> =>
    !canPull() || countPending(deps.db).normal > 0 ? Promise.resolve(null) : run();
  const onForeignRecord = (record: unknown): void => {
    const outcome = applyForeignCommand(deps, record);
    const row = appliedRowSchema.safeParse(record);
    if (outcome === FOREIGN_OUTCOME.Applied && row.success) {
      const { command_id: id, applied_at: at } = row.data;
      if (!markForeignApplied(deps.db, id, at)) {
        report(SYNC_ERROR_KIND.ForeignCommand, `${id}: unreadable applied_at ${at}, not recorded`);
      }
    }
    if (outcome === FOREIGN_OUTCOME.NeedsPull) void pull();
  };
  return { pull, onForeignRecord };
};
