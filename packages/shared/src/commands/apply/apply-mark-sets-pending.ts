import { SET_STATUS } from '../../model/workout-constants';
import { COMMAND_KIND } from '../vocabulary';
import type { Applier } from './apply-result';
import { markSets } from './mark-sets';

/** Undo of MarkSetsNotDone: the rows are pending again. */
export const applyMarkSetsPending: Applier<typeof COMMAND_KIND.MarkSetsPending> = (m, c) =>
  markSets(m, c, {
    from: SET_STATUS.NotDone,
    to: SET_STATUS.Pending,
    inverse: COMMAND_KIND.MarkSetsNotDone,
  });
