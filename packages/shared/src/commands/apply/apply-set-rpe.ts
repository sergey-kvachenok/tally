import { TABLE_NAME } from '../../model/table-name';
import { COMMAND_KIND } from '../vocabulary';
import type { Applier } from './apply-result';
import { findSet, isRefusal } from './lookups';
import { applied, updateRow } from './row-change-builders';

/** The RPE chip: the set's RPE changes (null clears it); undo restores the previous one. */
export const applySetRpe: Applier<typeof COMMAND_KIND.SetRpe> = (model, command) => {
  const { setId, workoutExerciseId, rpe } = command.payload;
  const set = findSet(model, command.payload);
  if (isRefusal(set)) return set;
  return applied([updateRow(TABLE_NAME.Sets, setId, { rpe }, command)], {
    kind: COMMAND_KIND.SetRpe,
    payload: { setId, workoutExerciseId, rpe: set.rpe },
  });
};
