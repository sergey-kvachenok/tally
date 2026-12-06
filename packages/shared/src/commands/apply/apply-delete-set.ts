import { TABLE_NAME } from '../../model/table-name';
import { COMMAND_KIND } from '../vocabulary';
import type { Applier } from './apply-result';
import { clearDraft } from './draft-rows';
import { checkNotWrittenLater, findSet, isRefusal } from './lookups';
import { applied, deleteRow } from './row-change-builders';

/** Remove a set at once (and the draft on it); undo restores the full row snapshot. */
export const applyDeleteSet: Applier<typeof COMMAND_KIND.DeleteSet> = (model, command) => {
  const set = findSet(model, command.payload);
  if (isRefusal(set)) return set;
  const later = checkNotWrittenLater(command, [set]);
  if (later !== null) return later;
  const workoutId = model.getWorkoutExercise(set.workoutExerciseId)?.workoutId;
  const draft =
    workoutId === undefined ? [] : clearDraft(model, command, workoutId, (d) => d.setId === set.id);
  return applied([deleteRow(TABLE_NAME.Sets, set.id, command), ...draft], {
    kind: COMMAND_KIND.RestoreSet,
    payload: { set },
  });
};
