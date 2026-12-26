import type { ReadModel, RowChange } from '@tally/shared/commands';

import type { AppState } from './app-state';
import type { AppStore } from './app-store';
import { applyTouched } from './apply-touched';
import { forgetPastTimes } from './history-reader';
import { projectModel } from './project-model';
import { touchedRowsOf, touchesWorkout } from './touched-rows';

// The only writers of the app store; called by dispatch and the runtime, never by screens.

/** The full projection: on start and when a point update failed. Unchanged slices keep identity. */
export const projectInto = (store: AppStore, model: ReadModel): void => {
  forgetPastTimes();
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
  if (touchesWorkout(rows)) forgetPastTimes();
  setChanged(store, applyTouched(model, store.getState(), rows));
};

const setChanged = (store: AppStore, next: AppState): void => {
  const state = store.getState();
  const keys = Object.keys(next) as (keyof AppState)[];
  const changed = keys.filter((key) => next[key] !== state[key]);
  if (changed.length > 0) store.setState(Object.fromEntries(changed.map((k) => [k, next[k]])));
};
