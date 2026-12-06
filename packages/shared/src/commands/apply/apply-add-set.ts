import type { WorkoutSet } from '../../model/set';
import { TABLE_NAME } from '../../model/table-name';
import { SET_STATUS } from '../../model/workout-constants';
import { restOverrunSec } from '../../stats/rest-overrun';
import { COMMAND_KIND } from '../vocabulary';
import type { Applier } from './apply-result';
import { checkNewSet } from './lookups';
import { applied, newRowClocks, upsertRow } from './row-change-builders';

/** "+ set": a new pending row with its plan; undo deletes it. */
export const applyAddSet: Applier<typeof COMMAND_KIND.AddSet> = (model, command, clock) => {
  const { setId, workoutExerciseId, ...plan } = command.payload;
  const refused = checkNewSet(model, { id: setId, workoutExerciseId, setNo: plan.setNo });
  if (refused !== null) return refused;
  const row: WorkoutSet = {
    id: setId,
    userId: model.userId,
    workoutExerciseId,
    ...plan,
    status: SET_STATUS.Pending,
    weightKg: null,
    reps: null,
    seconds: null,
    distanceM: null,
    rpe: null,
    inputValue: null,
    startedAt: null,
    doneAt: null,
    actualRestSec: null,
    restOverrunSec: restOverrunSec(plan.plannedRestSec, null),
    ...newRowClocks(command, clock),
  };
  return applied([upsertRow(TABLE_NAME.Sets, row, command)], {
    kind: COMMAND_KIND.DeleteSet,
    payload: { setId, workoutExerciseId },
  });
};
