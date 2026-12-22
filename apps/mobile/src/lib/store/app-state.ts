import type { UserSettings } from '@tally/shared/model';

// What screens read: the settings and the state of the outbox. Written only through store-writes.ts:
// a command patches exactly the rows it touched; the runtime start projects everything.

export type SyncStatus = {
  /** Unconfirmed commands that are not refused. */
  readonly pending: number;
  /** Commands a rule refusal holds on the phone until the user decides about them. */
  readonly refused: number;
  /** The last sync pass that ended failed, so what waits could not be sent. Never stored. */
  readonly isStalled: boolean;
  /** Whether the phone has a network (network/watch-network.ts). Never stored. */
  readonly isOnline: boolean;
  /**
   * The phone found that the session of its user is gone (decisions/offline.md, "Losing the
   * session"); until a sending or a read finds that, it does not know. Never stored.
   */
  readonly isSessionLost: boolean;
};

/** The rows the store projects from SQLite. */
export type Projection = {
  readonly settings: UserSettings | null;
};

export type AppState = Projection & { readonly sync: SyncStatus };

const EMPTY_PROJECTION: Projection = { settings: null };

export const INITIAL_APP_STATE: AppState = {
  ...EMPTY_PROJECTION,
  sync: { pending: 0, refused: 0, isStalled: false, isOnline: true, isSessionLost: false },
};
