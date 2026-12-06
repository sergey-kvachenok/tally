import { TABLE_NAME } from '../../model/table-name';
import { SET_STATUS } from '../../model/workout-constants';
import { restOverrunSec } from '../../stats/rest-overrun';
import { REFUSAL_REASON } from '../refusal';
import { COMMAND_KIND } from '../vocabulary';
import type { Applier } from './apply-result';
import { clearDraft } from './draft-rows';
import { checkSetWorkoutOpen, findCard, isRefusal } from './lookups';
import { findOrRestoreSet } from './restore-lost-set';
import { applied, isLater, refuse, updateRow } from './row-change-builders';
import { logValuesOf } from './set-log-values';

/**
 * "✓": a pending or not-done set becomes done with its values; startedAt stays as it is. The
 * active-row draft of this set goes (it is logged now). A set another device removed comes
 * back from `restore` (findOrRestoreSet).
 */
export const applyLogSet: Applier<typeof COMMAND_KIND.LogSet> = (model, command, clock) => {
  const { setId, workoutExerciseId, doneAt } = command.payload;
  const values = logValuesOf(command.payload);
  const found = findOrRestoreSet(model, command, clock, true);
  if (isRefusal(found)) return found;
  const { set, restored } = found;
  if (set.status === SET_STATUS.Done) return refuse(REFUSAL_REASON.SetAlreadyDone);
  // A set brought back was checked against its workout by findOrRestoreSet.
  const closed = restored.length > 0 ? null : checkSetWorkoutOpen(model, set);
  if (closed !== null) return closed;
  if (set.startedAt !== null && isLater(set.startedAt, doneAt)) {
    return refuse(REFUSAL_REASON.SetStartAfterDone);
  }
  const patch = {
    status: SET_STATUS.Done,
    doneAt,
    ...values,
    restOverrunSec: restOverrunSec(values.plannedRestSec, values.actualRestSec),
  };
  const card = findCard(model, workoutExerciseId);
  const draft = isRefusal(card)
    ? []
    : clearDraft(model, command, card.workoutId, (d) => d.setId === setId);
  return applied([...restored, updateRow(TABLE_NAME.Sets, setId, patch, command), ...draft], {
    kind: COMMAND_KIND.UnlogSet,
    payload: {
      setId,
      workoutExerciseId,
      restore: { status: set.status, doneAt: set.doneAt, ...logValuesOf(set) },
    },
  });
};
