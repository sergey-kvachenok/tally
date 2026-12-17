import type { ReadModel, RowChange } from '@tally/shared/commands';

import type { LocalDb } from '../db/local-db';
import type { TouchedRow } from '../db/touched-rows';
import { countOutbox } from '../db/outbox';
import type { Projection, SyncStatus } from './app-state';
import type { AppStore } from './app-store';
import { applyTouched } from './apply-touched';
import { projectModel } from './project-model';

// The only writers of the app store; called by dispatch and by sync, never by screens.

/** The full projection: on start and after sync wrote rows. Unchanged slices keep identity. */
export const projectInto = (store: AppStore, model: ReadModel): void => {
  setChanged(store, projectModel(model, store.getState()));
};

/** Point update after a command wrote rows. */
export const applyTouchedRows = (
  store: AppStore,
  model: ReadModel,
  rows: readonly TouchedRow[],
): void => {
  if (rows.length === 0) return;
  setChanged(store, applyTouched(model, store.getState(), rows));
};

/** The distinct rows a list of changes wrote. */
export const rowsOfChanges = (changes: readonly RowChange[]): readonly TouchedRow[] => {
  const rows = new Map<string, TouchedRow>();
  for (const { table, id } of changes) rows.set(`${table}:${id}`, { table, id });
  return [...rows.values()];
};

const setChanged = (store: AppStore, next: Projection): void => {
  const state = store.getState();
  const keys = Object.keys(next) as (keyof Projection)[];
  const changed = keys.filter((key) => next[key] !== state[key]);
  if (changed.length > 0) store.setState(Object.fromEntries(changed.map((k) => [k, next[k]])));
};

/** Merges a sync status change; a no-op change keeps the same object. */
export const patchSync = (store: AppStore, patch: Partial<SyncStatus>): void => {
  const sync = store.getState().sync;
  const next = { ...sync, ...patch };
  const same = (Object.keys(next) as (keyof SyncStatus)[]).every((k) => next[k] === sync[k]);
  if (!same) store.setState({ sync: next });
};

/**
 * Pending and quarantined counts from the outbox in one statement (after a send, a retry or a
 * discard of the quarantine; dispatch counts pending up itself).
 */
export const refreshPending = (store: AppStore, db: LocalDb): void => {
  const { normal, quarantined } = countOutbox(db);
  patchSync(store, { pendingNormal: normal, quarantined });
};
