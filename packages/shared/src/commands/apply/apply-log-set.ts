import { TABLE_NAME } from '../../model/table-name';
import { SET_STATUS } from '../../model/workout-constants';
import { restOverrunSec } from '../../stats/rest-overrun';
import { REFUSAL_REASON } from '../refusal';
import { COMMAND_KIND } from '../vocabulary';
import type { Applier } from './apply-result';
import { clearDraft } from './draft-rows';
import { findSetWorkout, isRefusal } from './lookups';
import { findOrRestoreSet } from './restore-lost-set';
import { finishAfterLog } from './restore-lost-workout';
import { applied, isLater, refuse, updateRow } from './row-change-builders';
import { logValuesOf } from './set-log-values';

/**
 * "✓": a pending or not-done set becomes done with its values; startedAt stays as it is. The
 * active-row draft of this set goes (it is logged now). A set another device removed comes
 * back from `restore` (findOrRestoreSet); a set done in a workout finished meanwhile is kept
 * and moves finishedAt (finishAfterLog). The history screen fixes sets with EditSet.
 */
export const applyLogSet: Applier<typeof COMMAND_KIND.LogSet> = (model, command, clock) => {
  const { setId, workoutExerciseId, doneAt, restore } = command.payload;
  const values = logValuesOf(command.payload);
  const found = findOrRestoreSet(model, command, clock);
  if (isRefusal(found)) return found;
  const { set, restored } = found;
  if (set.status === SET_STATUS.Done) return refuse(REFUSAL_REASON.SetAlreadyDone);
  // A set brought back was checked against its workout by findOrRestoreSet.
  const workout = restored.length > 0 ? null : findSetWorkout(model, set, true);
  if (workout !== null && isRefusal(workout)) return workout;
  const workoutId = workout?.id ?? restore?.workoutId ?? '';
  if (set.startedAt !== null && isLater(set.startedAt, doneAt)) {
    return refuse(REFUSAL_REASON.SetStartAfterDone);
  }
  const patch = {
    status: SET_STATUS.Done,
    doneAt,
    ...values,
    restOverrunSec: restOverrunSec(values.plannedRestSec, values.actualRestSec),
  };
  const draft = clearDraft(model, command, workoutId, (d) => d.setId === setId);
  const finish = finishAfterLog(model, command, workoutId);
  const changes = [...restored, updateRow(TABLE_NAME.Sets, setId, patch, command), ...finish];
  return applied([...changes, ...draft], {
    kind: COMMAND_KIND.UnlogSet,
    payload: {
      setId,
      workoutExerciseId,
      restore: { status: set.status, doneAt: set.doneAt, ...logValuesOf(set) },
    },
  });
};
