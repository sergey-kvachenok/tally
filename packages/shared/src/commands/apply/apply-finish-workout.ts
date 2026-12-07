import { TABLE_NAME } from '../../model/table-name';
import { REFUSAL_REASON } from '../refusal';
import { COMMAND_KIND } from '../vocabulary';
import type { Applier } from './apply-result';
import { findWorkout, isRefusal, lastDoneAtOf } from './lookups';
import { applied, isLater, refuse, updateRow } from './row-change-builders';

/**
 * Finish or auto-close a running workout; undo reopens it. finishedAt is never before a done
 * set (max of the payload's and the last doneAt; decisions/commands.md).
 */
export const applyFinishWorkout: Applier<typeof COMMAND_KIND.FinishWorkout> = (model, command) => {
  const { workoutId, finishedAt, finishKind } = command.payload;
  const workout = findWorkout(model, workoutId);
  if (isRefusal(workout)) return workout;
  if (workout.finishedAt !== null) return refuse(REFUSAL_REASON.WorkoutFinished);
  if (isLater(workout.startedAt, finishedAt)) return refuse(REFUSAL_REASON.FinishBeforeStart);
  // Never before a done set: a set logged elsewhere first keeps finish and log commuting.
  const lastDone = lastDoneAtOf(model, workoutId);
  const end = lastDone !== null && isLater(lastDone, finishedAt) ? lastDone : finishedAt;
  const patch = { finishedAt: end, finishKind };
  return applied([updateRow(TABLE_NAME.Workouts, workoutId, patch, command)], {
    kind: COMMAND_KIND.ReopenWorkout,
    payload: { workoutId },
  });
};
