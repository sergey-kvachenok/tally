import { TABLE_NAME } from '../../model/table-name';
import { COMMAND_KIND } from '../vocabulary';
import type { Applier } from './apply-result';
import { findSet, isRefusal } from './lookups';
import { applied, deleteRow } from './row-change-builders';

/** Remove a set at once; undo restores the full row snapshot. */
export const applyDeleteSet: Applier<typeof COMMAND_KIND.DeleteSet> = (model, command) => {
  const set = findSet(model, command.payload);
  if (isRefusal(set)) return set;
  return applied([deleteRow(TABLE_NAME.Sets, set.id, command)], {
    kind: COMMAND_KIND.RestoreSet,
    payload: { set },
  });
};
