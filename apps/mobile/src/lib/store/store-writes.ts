import type { ReadModel } from '@tally/shared/commands';

import type { LocalDb } from '../db/local-db';
import { countPending } from '../db/outbox';
import type { SyncStatus } from './app-state';
import type { AppStore } from './app-store';
import { projectModel } from './project-model';

// The only writers of the app store; called by dispatch and by sync, never by screens.

/** Re-projects the model into the store; unchanged slices keep their identity. */
export const projectInto = (store: AppStore, model: ReadModel): void => {
  const state = store.getState();
  const next = projectModel(model, state);
  const changed =
    next.workout !== state.workout ||
    next.exercises !== state.exercises ||
    next.setsByCard !== state.setsByCard ||
    next.draft !== state.draft ||
    next.settings !== state.settings;
  if (changed) store.setState(next);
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
