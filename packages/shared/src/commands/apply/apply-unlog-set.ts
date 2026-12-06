import { TABLE_NAME } from '../../model/table-name';
import { SET_STATUS } from '../../model/workout-constants';
import { restOverrunSec } from '../../stats/rest-overrun';
import { REFUSAL_REASON } from '../refusal';
import { COMMAND_KIND } from '../vocabulary';
import type { Applier } from './apply-result';
import { findSet, isRefusal } from './lookups';
import { applied, refuse, updateRow } from './row-change-builders';
import { logValuesOf } from './set-log-values';

/** Undo of "✓": the set returns to the state the payload carries; undo logs it again. */
export const applyUnlogSet: Applier<typeof COMMAND_KIND.UnlogSet> = (model, command) => {
  const { setId, workoutExerciseId, restore } = command.payload;
  const set = findSet(model, command.payload);
  if (isRefusal(set)) return set;
  if (set.status !== SET_STATUS.Done || set.doneAt === null) {
    return refuse(REFUSAL_REASON.SetNotDone);
  }
  const patch = {
    ...restore,
    restOverrunSec: restOverrunSec(restore.plannedRestSec, restore.actualRestSec),
  };
  return applied([updateRow(TABLE_NAME.Sets, setId, patch, command)], {
    kind: COMMAND_KIND.LogSet,
    payload: { setId, workoutExerciseId, ...logValuesOf(set), doneAt: set.doneAt },
  });
};
