import { TABLE_NAME } from '../../model/table-name';
import { SET_STATUS } from '../../model/workout-constants';
import { restOverrunSec } from '../../stats/rest-overrun';
import { REFUSAL_REASON } from '../refusal';
import { COMMAND_KIND } from '../vocabulary';
import type { Applier } from './apply-result';
import { clearDraft } from './draft-rows';
import { checkSetWorkoutOpen, findCard, findSet, isRefusal } from './lookups';
import { applied, isLater, refuse, updateRow } from './row-change-builders';
import { logValuesOf } from './set-log-values';

/**
 * "✓": a pending or not-done set becomes done with its values; startedAt stays as it is. The
 * active-row draft of this set goes (it is logged now).
 */
export const applyLogSet: Applier<typeof COMMAND_KIND.LogSet> = (model, command) => {
  const { setId, workoutExerciseId, doneAt, ...values } = command.payload;
  const set = findSet(model, command.payload);
  if (isRefusal(set)) return set;
  if (set.status === SET_STATUS.Done) return refuse(REFUSAL_REASON.SetAlreadyDone);
  const closed = checkSetWorkoutOpen(model, set);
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
  return applied([updateRow(TABLE_NAME.Sets, setId, patch, command), ...draft], {
    kind: COMMAND_KIND.UnlogSet,
    payload: {
      setId,
      workoutExerciseId,
      restore: { status: set.status, doneAt: set.doneAt, ...logValuesOf(set) },
    },
  });
};
