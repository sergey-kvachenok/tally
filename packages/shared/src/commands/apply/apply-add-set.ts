import { TABLE_NAME } from '../../model/table-name';
import { COMMAND_KIND } from '../vocabulary';
import type { Applier } from './apply-result';
import { checkNewSet } from './lookups';
import { pendingSetRow } from './pending-set';
import { applied, upsertRow } from './row-change-builders';

/** "+ set": a new pending row with its plan; undo deletes it. */
export const applyAddSet: Applier<typeof COMMAND_KIND.AddSet> = (model, command, clock) => {
  const { setId, workoutExerciseId, ...plan } = command.payload;
  const refused = checkNewSet(model, { id: setId, workoutExerciseId, setNo: plan.setNo });
  if (refused !== null) return refused;
  const row = pendingSetRow(model, command, clock, { id: setId, workoutExerciseId, plan });
  return applied([upsertRow(TABLE_NAME.Sets, row, command)], {
    kind: COMMAND_KIND.DeleteSet,
    payload: { setId, workoutExerciseId },
  });
};
