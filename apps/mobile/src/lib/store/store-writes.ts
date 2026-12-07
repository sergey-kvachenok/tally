import type { LocalDb } from '../db/local-db';
import type { PhoneReadModel } from '../db/phone-read-model';
import { countPending } from '../db/outbox';
import type { SyncStatus } from './app-state';
import type { AppStore } from './app-store';
import { projectModel } from './project-model';

// The only writers of the app store; called by dispatch and by sync, never by screens.

/** Re-projects the model into the store; unchanged slices keep their identity. */
export const projectInto = (store: AppStore, model: PhoneReadModel): void => {
  const state = store.getState();
  const next = projectModel(model, state);
  const keys = Object.keys(next) as (keyof typeof next)[];
  if (keys.some((key) => next[key] !== state[key])) store.setState(next);
};

/** Merges a sync status change; a no-op change keeps the same object. */
export const patchSync = (store: AppStore, patch: Partial<SyncStatus>): void => {
  const sync = store.getState().sync;
  const next = { ...sync, ...patch };
  const same = (Object.keys(next) as (keyof SyncStatus)[]).every((k) => next[k] === sync[k]);
  if (!same) store.setState({ sync: next });
};

/** Pending counts from the outbox into the sync status. */
export const refreshPending = (store: AppStore, db: LocalDb): void => {
  const pending = countPending(db);
  patchSync(store, { pendingNormal: pending.normal, pendingLow: pending.low });
};
