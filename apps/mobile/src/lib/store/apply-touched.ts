import type { ReadModel } from '@tally/shared/commands';
import { TABLE_NAME } from '@tally/shared/model';

import type { Projection } from './app-state';
import { exerciseSlices } from './exercise-slices';
import { reuseRow } from './stable-rows';
import type { TouchedRow } from './touched-rows';
import { workoutSlices } from './workout-slices';

// Point updates (state-model.md): only the slices whose rows a command touched are read back
// and replaced; every other slice keeps its object.

/** The store after `rows` were written. */
export const applyTouched = (
  model: ReadModel,
  state: Projection,
  rows: readonly TouchedRow[],
): Projection => {
  const tables = new Set(rows.map((row) => row.table));
  const settings = tables.has(TABLE_NAME.UserSettings)
    ? reuseRow(state.settings, model.getSettings(model.userId))
    : state.settings;
  return {
    settings,
    ...exerciseSlices(model, state, rows),
    ...workoutSlices(model, state, rows),
  };
};
