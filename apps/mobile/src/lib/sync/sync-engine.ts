import { createSqliteReadModel } from '../db/sqlite-read-model';
import { patchSync, projectInto, refreshPending } from '../store/store-writes';
import { createEngineFlush } from './engine-flush';
import { createEnginePull } from './engine-pull';
import type { FlushResult } from './outbox-sender';
import type { PullResult } from './pull';
import { consoleSyncErrorReporter } from './report-sync-error';
import type { SyncEngineDeps } from './sync-engine-deps';
import { createSyncScheduler } from './sync-scheduler';

// Wires the flush (register, send, repair), the scheduler, pull and Realtime to the store.
// Triggers: network back (and the first network report on start), foreground, and dispatch
// (debounced).

export type { SyncEngineDeps } from './sync-engine-deps';

export type SyncEngine = {
  /** After a dispatch that enqueued a command. */
  readonly requestSend: () => void;
  /** Send, then pull (app open, foreground, network back). */
  readonly refresh: () => Promise<FlushResult | null>;
  readonly pull: () => Promise<PullResult | null>;
  readonly stop: () => void;
};

export const startSyncEngine = (deps: SyncEngineDeps): SyncEngine => {
  const { db, store } = deps;
  const isOnline = (): boolean => store.getState().sync.online;
  const report = deps.reportSyncError ?? consoleSyncErrorReporter;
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
  return {
    requestSend: scheduler.request,
    refresh,
    pull,
    stop: () => {
      scheduler.stop();
      for (const stop of stops) stop();
    },
  };
};
