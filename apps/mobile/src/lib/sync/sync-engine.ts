import { createSqliteReadModel } from '../db/sqlite-read-model';
import { patchSync, projectInto, refreshPending } from '../store/store-writes';
import { createEngineFlush } from './engine-flush';
import { createEnginePull } from './engine-pull';
import { createEngineRealtime, type EngineRealtime } from './engine-realtime';
import { createSessionGate } from './engine-session';
import type { FlushResult } from './outbox-sender';
import type { PullResult } from './pull';
import { createQuarantineActions } from './quarantine-actions';
import { appSyncErrorReporter } from './report-sync-error';
import type { SyncEngineDeps } from './sync-engine-deps';
import { createSyncScheduler } from './sync-scheduler';

// Wires the flush (register, send, deferred rows), the scheduler, pull, Realtime, the
// quarantine's "Retry" / "Discard" and the session gate to the store. Triggers: network back
// (and the first network report on start), foreground, and dispatch (debounced). Nothing
// reaches the server while the stored user is signed out (engine-session.ts).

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
  /** The banner's "Sign in again": the same session checked again; sync resumes if it is. */
  readonly signInAgain: () => Promise<void>;
  readonly stop: () => void;
};

export const startSyncEngine = (deps: SyncEngineDeps): SyncEngine => {
  const { db, store } = deps;
  const isOnline = (): boolean => store.getState().sync.online;
  const report = deps.reportSyncError ?? appSyncErrorReporter;
  let realtime: EngineRealtime | null = null;
  const gate = createSessionGate(deps.session, store, report, (active) => {
    if (active) realtime?.start();
    else realtime?.stop();
  });
  const flush = gate.guard(createEngineFlush(deps, report));
  const canSend = (): boolean => isOnline() && !gate.isSignedOut();
  const scheduler = createSyncScheduler({ flush, isOnline: canSend, timers: deps.timers });
  const canPull = (): boolean => isOnline() && gate.isActive();
  const { pull, onForeignRecord } = createEnginePull(deps, canPull, report);
  realtime = createEngineRealtime(deps, gate.isActive, onForeignRecord);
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
    realtime.stop,
    gate.stop,
  ];
  // Subscribes only with the stored user's token (session-gateway.ts), else nothing.
  realtime.start();
  projectInto(store, createSqliteReadModel(db, deps.userId));
  refreshPending(store, db);
  const quarantine = createQuarantineActions(deps, report, scheduler.now);
  return {
    requestSend: scheduler.request,
    refresh,
    pull,
    retryUnsaved: quarantine.retry,
    discardUnsaved: quarantine.discard,
    signInAgain: async () => {
      if (await gate.restore()) await refresh();
    },
    stop: () => {
      scheduler.stop();
      for (const stop of stops) stop();
    },
  };
};
