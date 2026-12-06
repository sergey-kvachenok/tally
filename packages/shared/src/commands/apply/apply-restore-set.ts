import { TABLE_NAME } from '../../model/table-name';
import { COMMAND_KIND } from '../vocabulary';
import type { Applier } from './apply-result';
import { checkNewSet } from './lookups';
import { applied, upsertRow } from './row-change-builders';

/**
 * Undo of DeleteSet: the snapshot comes back field for field. Owner and LWW clock are the
 * restoring command's, so a restore never writes into another account or back in time.
 */
export const applyRestoreSet: Applier<typeof COMMAND_KIND.RestoreSet> = (model, command, clock) => {
  const { set } = command.payload;
  const refused = checkNewSet(model, set);
  if (refused !== null) return refused;
  const row = {
    ...set,
    userId: model.userId,
    updatedAt: clock().toISOString(),
    clientTs: command.clientTs,
  };
  return applied([upsertRow(TABLE_NAME.Sets, row, command)], {
    kind: COMMAND_KIND.DeleteSet,
    payload: { setId: set.id, workoutExerciseId: set.workoutExerciseId },
  });
};
