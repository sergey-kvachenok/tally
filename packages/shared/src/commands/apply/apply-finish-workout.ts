import { TABLE_NAME } from '../../model/table-name';
import type { Workout } from '../../model/workout';
import { FINISH_KIND } from '../../model/workout-constants';
import { REFUSAL_REASON } from '../refusal';
import { COMMAND_KIND } from '../vocabulary';
import type { ApplyRefusal, Applier } from './apply-result';
import { findWorkout, isRefusal, lastDoneAtOf } from './lookups';
import { applied, isLater, refuse, updateRow } from './row-change-builders';

/**
 * Last write wins on the workout's lifecycle (decisions/commands.md): a finish older than its
 * last start, finish or reopen is refused; a finish newer than an automatic close finishes
 * the workout again. null = the finish applies.
 */
const finishRefusal = (workout: Workout, clientTs: string): ApplyRefusal | null => {
  if (workout.finishedAt === null) {
    return isLater(workout.lifecycleTs, clientTs) ? refuse(REFUSAL_REASON.WrittenLater) : null;
  }
  return isLater(clientTs, workout.lifecycleTs) && workout.finishKind === FINISH_KIND.Auto
    ? null
    : refuse(REFUSAL_REASON.WorkoutFinished);
};

/**
 * Finish or auto-close a running workout; undo reopens it. finishedAt is never before a done
 * set (max of the payload's and the last doneAt). A finish over an automatic close has no
 * undo: the workout was finished before it.
 */
export const applyFinishWorkout: Applier<typeof COMMAND_KIND.FinishWorkout> = (model, command) => {
  const { workoutId, finishedAt, finishKind } = command.payload;
  const workout = findWorkout(model, workoutId);
  if (isRefusal(workout)) return workout;
  const refused = finishRefusal(workout, command.clientTs);
  if (refused !== null) return refused;
  if (isLater(workout.startedAt, finishedAt)) return refuse(REFUSAL_REASON.FinishBeforeStart);
  const lastDone = lastDoneAtOf(model, workoutId);
  const end = lastDone !== null && isLater(lastDone, finishedAt) ? lastDone : finishedAt;
  const changes = [
    updateRow(
      TABLE_NAME.Workouts,
      workoutId,
      { finishedAt: end, finishKind, lifecycleTs: command.clientTs },
      command,
    ),
  ];
  return workout.finishedAt === null
    ? applied(changes, { kind: COMMAND_KIND.ReopenWorkout, payload: { workoutId } })
    : applied(changes);
};
