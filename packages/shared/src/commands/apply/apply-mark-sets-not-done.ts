import { SET_STATUS } from '../../model/workout-constants';
import { COMMAND_KIND } from '../vocabulary';
import type { Applier } from './apply-result';
import { markSets } from './mark-sets';

/** Moving on to the next exercise: the pending rows left behind stay grey (not done). */
export const applyMarkSetsNotDone: Applier<typeof COMMAND_KIND.MarkSetsNotDone> = (m, c) =>
  markSets(m, c, {
    from: SET_STATUS.Pending,
    to: SET_STATUS.NotDone,
    inverse: COMMAND_KIND.MarkSetsPending,
  });
