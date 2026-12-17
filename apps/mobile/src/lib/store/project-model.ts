import type { ReadModel } from '@tally/shared/commands';

import type { Projection } from './app-state';
import { reuseRow } from './stable-rows';

// The full projection: on start, and after every sync write (pull, a discard of the
// refused commands, the deferred retry). Unchanged objects are shared with `previous`.

export const projectModel = (model: ReadModel, previous: Projection): Projection => ({
  settings: reuseRow(previous.settings, model.getSettings(model.userId)),
});
