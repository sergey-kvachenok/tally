import { TABLE_NAME } from '../../model/table-name';
import { REFUSAL_REASON } from '../refusal';
import { COMMAND_KIND } from '../vocabulary';
import type { Applier } from './apply-result';
import { checkSetWorkoutOpen, findSet, isRefusal } from './lookups';
import { applied, isLater, refuse, updateRow } from './row-change-builders';

/** "Start set" on the rest bar or notification: records sets.started_at; "✓" works without it. */
export const applyStartSet: Applier<typeof COMMAND_KIND.StartSet> = (model, command) => {
  const { setId, workoutExerciseId, startedAt } = command.payload;
  const set = findSet(model, command.payload);
  if (isRefusal(set)) return set;
  if (startedAt !== null) {
    const closed = checkSetWorkoutOpen(model, set);
    if (closed !== null) return closed;
    if (set.doneAt !== null && isLater(startedAt, set.doneAt)) {
      return refuse(REFUSAL_REASON.SetStartAfterDone);
    }
  }
  return applied([updateRow(TABLE_NAME.Sets, setId, { startedAt }, command)], {
    kind: COMMAND_KIND.StartSet,
    payload: { setId, workoutExerciseId, startedAt: set.startedAt },
  });
};
