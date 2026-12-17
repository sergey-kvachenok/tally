import type { ReadModel, RowChange } from '@tally/shared/commands';

import type { LocalDb } from '../db/local-db';
import { countOutbox } from '../db/outbox';
import type { Projection, SyncStatus } from './app-state';
import type { AppStore } from './app-store';
import { applyTouched } from './apply-touched';
import { projectModel } from './project-model';
import { touchedRowsOf } from './touched-rows';

// The only writers of the app store; called by dispatch and the runtime, never by screens.

/** The full projection: on start and after a rolled-back gesture. Unchanged slices keep identity. */
export const projectInto = (store: AppStore, model: ReadModel): void => {
  setChanged(store, projectModel(model, store.getState()));
};

/** Point update after a command wrote `changes`: only the rows they touched are read back. */
export const applyTouchedRows = (
  store: AppStore,
  model: ReadModel,
  changes: readonly RowChange[],
): void => {
  const rows = touchedRowsOf(changes);
  if (rows.length === 0) return;
  setChanged(store, applyTouched(model, store.getState(), rows));
};

const setChanged = (store: AppStore, next: Projection): void => {
  const state = store.getState();
  const keys = Object.keys(next) as (keyof Projection)[];
  const changed = keys.filter((key) => next[key] !== state[key]);
  if (changed.length > 0) store.setState(Object.fromEntries(changed.map((k) => [k, next[k]])));
};

/** Merges a queue status change; a no-op change keeps the same object. */
export const patchSync = (store: AppStore, patch: Partial<SyncStatus>): void => {
  const sync = store.getState().sync;
  const next = { ...sync, ...patch };
  const same = (Object.keys(next) as (keyof SyncStatus)[]).every((k) => next[k] === sync[k]);
  if (!same) store.setState({ sync: next });
};

/**
 * Pending and refused counts from the outbox in one statement (on start and after a
 * rolled-back gesture; dispatch counts pending up itself).
 */
export const refreshPending = (store: AppStore, db: LocalDb): void => {
  patchSync(store, countOutbox(db));
};
