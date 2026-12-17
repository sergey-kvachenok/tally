import type { UserSettings } from '@tally/shared/model';

// What screens read: the settings and the outbox counts. Written only through store-writes.ts:
// a command patches exactly the rows it touched; the runtime start projects everything.

export type SyncStatus = {
  /** Unconfirmed commands that are not refused. */
  readonly pending: number;
  /** Commands a rule refusal holds on the phone until the user decides about them. */
  readonly refused: number;
};

/** The rows the store projects from SQLite. */
export type Projection = {
  readonly settings: UserSettings | null;
};

export type AppState = Projection & { readonly sync: SyncStatus };

export const EMPTY_PROJECTION: Projection = { settings: null };

export const INITIAL_APP_STATE: AppState = {
  ...EMPTY_PROJECTION,
  sync: { pending: 0, refused: 0 },
};
