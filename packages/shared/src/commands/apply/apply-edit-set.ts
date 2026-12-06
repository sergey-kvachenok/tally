import { TABLE_NAME } from '../../model/table-name';
import { restOverrunSec } from '../../stats/rest-overrun';
import { COMMAND_KIND } from '../vocabulary';
import type { Applier } from './apply-result';
import { isRefusal } from './lookups';
import { findOrRestoreSet } from './restore-lost-set';
import { editedFieldsOf } from './set-log-values';
import { applied, previousValues, updateRow } from './row-change-builders';

/**
 * Fix a set (live or in history): only the given fields change; undo restores them. A set
 * another device removed comes back from `restore` (findOrRestoreSet).
 */
export const applyEditSet: Applier<typeof COMMAND_KIND.EditSet> = (model, command, clock) => {
  const { setId, workoutExerciseId } = command.payload;
  const fields = editedFieldsOf(command.payload);
  const found = findOrRestoreSet(model, command, clock, false);
  if (isRefusal(found)) return found;
  const { set, restored } = found;
  const next = { ...set, ...fields };
  const patch = {
    ...fields,
    restOverrunSec: restOverrunSec(next.plannedRestSec, next.actualRestSec),
  };
  return applied([...restored, updateRow(TABLE_NAME.Sets, setId, patch, command)], {
    kind: COMMAND_KIND.EditSet,
    payload: { setId, workoutExerciseId, ...previousValues(set, fields) },
  });
};
