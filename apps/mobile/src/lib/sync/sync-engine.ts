import { createSqliteReadModel } from '../db/sqlite-read-model';
import { patchSync, projectInto, refreshPending } from '../store/store-writes';
import { createEngineFlush } from './engine-flush';
import { createEnginePull } from './engine-pull';
import type { FlushResult } from './outbox-sender';
import type { PullResult } from './pull';
import { createQuarantineActions } from './quarantine-actions';
import { appSyncErrorReporter } from './report-sync-error';
import type { SyncEngineDeps } from './sync-engine-deps';
import { createSyncScheduler } from './sync-scheduler';

// Wires the flush (register, send, deferred rows), the scheduler, pull, Realtime and the
// quarantine's "Retry" / "Discard" to the store. Triggers: network back (and the first
// network report on start), foreground, and dispatch (debounced).

export type { SyncEngineDeps } from './sync-engine-deps';

export type SyncEngine = {
  /** After a dispatch that enqueued a command. */
  readonly requestSend: () => void;
  /** Send, then pull (app open, foreground, network back). */
  readonly refresh: () => Promise<FlushResult | null>;
  readonly pull: () => Promise<PullResult | null>;
  /** The banner's "Retry": the quarantined commands are sent again, in order. */
  readonly retryUnsaved: () => void;
  /** The banner's "Discard": server copies back, commands gone, then "Undo". */
  readonly discardUnsaved: () => Promise<void>;
  readonly stop: () => void;
};

export const startSyncEngine = (deps: SyncEngineDeps): SyncEngine => {
  const { db, store } = deps;
  const isOnline = (): boolean => store.getState().sync.online;
  const report = deps.reportSyncError ?? appSyncErrorReporter;
  const flush = createEngineFlush(deps, report);
  const scheduler = createSyncScheduler({ flush, isOnline, timers: deps.timers });
  const { pull, onForeignRecord } = createEnginePull(deps, isOnline, report);
  const refresh = async (): Promise<FlushResult | null> => {
    if (!isOnline()) return null;
    const flushed = await flush();
    if (!flushed.ok) scheduler.request();
    await pull();
    return flushed;
  };
  const stops = [
    deps.watchNetwork((online) => {
      const cameOnline = online && !isOnline();
      patchSync(store, { online });
      if (cameOnline) void refresh();
    }),
    deps.watchForeground(() => void refresh()),
    deps.gateway.subscribeForeignCommands(deps.deviceId, onForeignRecord),
  ];
  projectInto(store, createSqliteReadModel(db, deps.userId));
  refreshPending(store, db);
  const quarantine = createQuarantineActions(deps, report, scheduler.now);
  return {
    requestSend: scheduler.request,
    refresh,
    pull,
    retryUnsaved: quarantine.retry,
    discardUnsaved: quarantine.discard,
    stop: () => {
      scheduler.stop();
      for (const stop of stops) stop();
    },
  };
};
