import { TABLE_NAME } from '../../model/table-name';
import { restOverrunSec } from '../../stats/rest-overrun';
import { COMMAND_KIND } from '../vocabulary';
import type { Applier } from './apply-result';
import { findSet, isRefusal } from './lookups';
import { applied, previousValues, updateRow } from './row-change-builders';

/** Fix a set (live or in history): only the given fields change; undo restores them. */
export const applyEditSet: Applier<typeof COMMAND_KIND.EditSet> = (model, command) => {
  const { setId, workoutExerciseId, ...fields } = command.payload;
  const set = findSet(model, command.payload);
  if (isRefusal(set)) return set;
  const next = { ...set, ...fields };
  const patch = {
    ...fields,
    restOverrunSec: restOverrunSec(next.plannedRestSec, next.actualRestSec),
  };
  return applied([updateRow(TABLE_NAME.Sets, setId, patch, command)], {
    kind: COMMAND_KIND.EditSet,
    payload: { setId, workoutExerciseId, ...previousValues(set, fields) },
  });
};
