import type { ReadModel } from '@tally/shared/commands';

import type { Projection } from './app-state';
import { exerciseSlices } from './exercise-slices';
import { reuseRow } from './stable-rows';
import { workoutSlices } from './workout-slices';

// The full projection: on start and after a rolled-back gesture. Unchanged objects are shared
// with `previous`.

export const projectModel = (model: ReadModel, previous: Projection): Projection => ({
  settings: reuseRow(previous.settings, model.getSettings(model.userId)),
  ...exerciseSlices(model, previous),
  ...workoutSlices(model, previous),
});
