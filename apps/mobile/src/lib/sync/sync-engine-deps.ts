import type { Clock } from '@tally/shared/commands';

import type { LocalDb } from '../db/local-db';
import type { AppStore } from '../store/app-store';
import type { ToastStore } from '../store/toast-store';
import type { InstallInfo } from './device-registration';
import type { EngineSession } from './engine-session';
import type { ReportSyncError } from './report-sync-error';
import type { SyncGateway } from './supabase-gateway';
import type { Timers } from '../runtime/system-timers';

/** What the sync engine runs on; the app passes the real ones, tests the fakes. */
export type SyncEngineDeps = {
  readonly db: LocalDb;
  readonly store: AppStore;
  readonly toasts: ToastStore;
  readonly userId: string;
  readonly deviceId: string;
  readonly clock: Clock;
  readonly gateway: SyncGateway;
  readonly install: InstallInfo;
  /** The stored user's session: sync runs only while it is active. */
  readonly session: EngineSession;
  readonly watchNetwork: (onChange: (online: boolean) => void) => () => void;
  readonly watchForeground: (onForeground: () => void) => () => void;
  readonly timers: Timers;
  /** Sink of failures nothing else surfaces; defaults to the error sink. */
  readonly reportSyncError?: ReportSyncError;
};
