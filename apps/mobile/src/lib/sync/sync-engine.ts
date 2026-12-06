import type { Clock } from '@tally/shared/commands';
import { MESSAGE_KEY } from '@tally/shared/i18n';

import type { LocalDb } from '../db/local-db';
import { countPending } from '../db/outbox';
import { createSqliteReadModel } from '../db/sqlite-read-model';
import type { AppStore } from '../store/app-store';
import { patchSync, projectInto, refreshPending } from '../store/store-writes';
import { showToast, TOAST_KIND, type ToastStore } from '../store/toast-store';
import { createApplyCommandsTransport } from './apply-commands-transport';
import {
  createDeviceRegistrar,
  type DeviceRegistrar,
  flushAsRegistered,
  type InstallInfo,
} from './device-registration';
import { applyForeignCommand, FOREIGN_OUTCOME } from './foreign-command';
import { createOutboxSender, type FlushResult, SENDER_FAILURE } from './outbox-sender';
import { pullChanges, type PullResult } from './pull';
import { repairRefused, type RepairResult } from './repair-refused';
import {
  consoleSyncErrorReporter,
  type ReportSyncError,
  SYNC_ERROR_KIND,
} from './report-sync-error';
import type { SyncGateway } from './supabase-gateway';
import { createSyncScheduler, type Timers } from './sync-scheduler';

// Wires the sender, the scheduler, pull and Realtime to the store. Triggers: network back
// (and the first network report on start), foreground, and dispatch (debounced). Every send
// registers the device first (once per user) and is followed by the repair of refused
// commands (their rows back to the server's, then one toast each). Pull runs only with no
// normal command waiting, so it never shows older server values over them.

export type SyncEngineDeps = {
  readonly db: LocalDb;
  readonly store: AppStore;
  readonly toasts: ToastStore;
  readonly userId: string;
  readonly deviceId: string;
  readonly clock: Clock;
  readonly gateway: SyncGateway;
  readonly install: InstallInfo;
  readonly watchNetwork: (onChange: (online: boolean) => void) => () => void;
  readonly watchForeground: (onForeground: () => void) => () => void;
  readonly timers: Timers;
  /** Sink of failures nothing else surfaces; defaults to console.error. */
  readonly reportSyncError?: ReportSyncError;
};

export type SyncEngine = {
  /** After a dispatch that enqueued a command. */
  readonly requestSend: () => void;
  /** Send, then pull (app open, foreground, network back). */
  readonly refresh: () => Promise<FlushResult | null>;
  readonly pull: () => Promise<PullResult | null>;
  readonly stop: () => void;
};

const senderOf = (deps: SyncEngineDeps, registrar: DeviceRegistrar) =>
  createOutboxSender({
    db: deps.db,
    send: createApplyCommandsTransport(deps.gateway.invoke),
    shouldResend: registrar.shouldResend,
    onOutboxChanged: () => {
      refreshPending(deps.store, deps.db);
    },
  });

/** One repair at a time: a repair requested while one runs joins it. */
const repairerOf = (deps: SyncEngineDeps, report: ReportSyncError) => {
  let running: Promise<RepairResult> | null = null;
  const repair = () =>
    repairRefused({
      db: deps.db,
      selectByIds: deps.gateway.selectByIds,
      onRepaired: ({ commandId }) => {
        const message = { key: MESSAGE_KEY.ToastCommandRefused };
        showToast(deps.toasts, { id: commandId, kind: TOAST_KIND.Refusal, message });
      },
      onUnreadable: (detail) => {
        report(SYNC_ERROR_KIND.UnreadableRow, detail);
      },
    });
  return (): Promise<RepairResult> => {
    running ??= repair().finally(() => {
      running = null;
    });
    return running;
  };
};

/** The send, then the repair of whatever the server refused (this time or before). */
const withRepair =
  (deps: SyncEngineDeps, send: () => Promise<FlushResult>, repair: () => Promise<RepairResult>) =>
  async (): Promise<FlushResult> => {
    const flushed = await send();
    const repaired = await repair();
    if (repaired.ok && repaired.repaired > 0) {
      projectInto(deps.store, createSqliteReadModel(deps.db, deps.userId));
      refreshPending(deps.store, deps.db);
    }
    if (repaired.ok || !flushed.ok) return flushed;
    return { ok: false, failure: SENDER_FAILURE.Repair, detail: repaired.detail };
  };

const pullerOf =
  (deps: SyncEngineDeps, isOnline: () => boolean) => async (): Promise<PullResult | null> => {
    if (!isOnline() || countPending(deps.db).normal > 0) return null;
    const result = await pullChanges(deps.db, deps.gateway.selectSince);
    if (result.ok) {
      projectInto(deps.store, createSqliteReadModel(deps.db, deps.userId));
      patchSync(deps.store, { lastPullAt: result.lastPullAt });
    }
    return result;
  };

export const startSyncEngine = (deps: SyncEngineDeps): SyncEngine => {
  const { db, store } = deps;
  const isOnline = (): boolean => store.getState().sync.online;
  const report = deps.reportSyncError ?? consoleSyncErrorReporter;
  const registrar = createDeviceRegistrar(deps);
  const send = flushAsRegistered(registrar, senderOf(deps, registrar).flush);
  const flush = withRepair(deps, send, repairerOf(deps, report));
  const scheduler = createSyncScheduler({ flush, isOnline, timers: deps.timers });
  const pull = pullerOf(deps, isOnline);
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
    deps.gateway.subscribeForeignCommands(deps.deviceId, (record) => {
      if (applyForeignCommand(deps, record) === FOREIGN_OUTCOME.NeedsPull) void pull();
    }),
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
