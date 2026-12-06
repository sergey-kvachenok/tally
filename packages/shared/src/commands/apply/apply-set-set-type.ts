import { TABLE_NAME } from '../../model/table-name';
import { COMMAND_KIND } from '../vocabulary';
import type { Applier } from './apply-result';
import { findSet, isRefusal } from './lookups';
import { applied, updateRow } from './row-change-builders';

/** Tap on the number or "warm-up" chip: the type and its source change; undo restores both. */
export const applySetSetType: Applier<typeof COMMAND_KIND.SetSetType> = (model, command) => {
  const { setId, workoutExerciseId, setType, typeSource } = command.payload;
  const set = findSet(model, command.payload);
  if (isRefusal(set)) return set;
  return applied([updateRow(TABLE_NAME.Sets, setId, { setType, typeSource }, command)], {
    kind: COMMAND_KIND.SetSetType,
    payload: { setId, workoutExerciseId, setType: set.setType, typeSource: set.typeSource },
  });
};
