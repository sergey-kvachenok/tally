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
import { createOutboxSender, type FlushResult } from './outbox-sender';
import { pullChanges, type PullResult } from './pull';
import type { SyncGateway } from './supabase-gateway';
import { createSyncScheduler, type Timers } from './sync-scheduler';

// Wires the sender, the scheduler, pull and Realtime to the store. Triggers: network back
// (and the first network report on start), foreground, and dispatch (debounced). Every send
// registers the device first (once per user). Pull runs only with no normal command
// waiting, so it never shows older server values over them.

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
    onRefused: (outcome) => {
      const id = outcome.commandId ?? '';
      showToast(deps.toasts, {
        id,
        kind: TOAST_KIND.Refusal,
        message: { key: MESSAGE_KEY.ToastCommandRefused },
      });
    },
    onOutboxChanged: () => {
      refreshPending(deps.store, deps.db);
    },
  });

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
  const registrar = createDeviceRegistrar(deps);
  const flush = flushAsRegistered(registrar, senderOf(deps, registrar).flush);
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
