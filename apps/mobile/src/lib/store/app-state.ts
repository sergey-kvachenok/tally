import type { UserSettings } from '@tally/shared/model';

// What screens read: the settings and the sync status. Written only by dispatch and sync
// (store-writes.ts): a command patches exactly the rows it touched; sync projects again.

export type SyncStatus = {
  readonly online: boolean;
  /** Unconfirmed normal-priority commands. */
  readonly pendingNormal: number;
  readonly lastPullAt: string | null;
  /** Commands a rule refusal holds on the phone until the user retries or discards them. */
  readonly quarantined: number;
  /** The command the queue waits on failed SAVE_RETRY_ALERT_ATTEMPTS sends or more. */
  readonly retrying: boolean;
  /** The stored user's session is gone: sync stopped, the data stays on the phone. */
  readonly signedOut: boolean;
};

/** The rows the store projects from SQLite. */
export type Projection = {
  readonly settings: UserSettings | null;
};

export type AppState = Projection & { readonly sync: SyncStatus };

export const EMPTY_PROJECTION: Projection = { settings: null };

export const INITIAL_APP_STATE: AppState = {
  ...EMPTY_PROJECTION,
  sync: {
    online: false,
    pendingNormal: 0,
    lastPullAt: null,
    quarantined: 0,
    retrying: false,
    signedOut: false,
  },
};
