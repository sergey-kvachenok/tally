import { TABLE_NAME } from '../../model/table-name';
import { REFUSAL_REASON } from '../refusal';
import { COMMAND_KIND } from '../vocabulary';
import type { Applier } from './apply-result';
import { findWorkout, isRefusal } from './lookups';
import { applied, refuse, updateRow } from './row-change-builders';

/** History → reopen: a finished workout runs again unless another one is running. */
export const applyReopenWorkout: Applier<typeof COMMAND_KIND.ReopenWorkout> = (model, command) => {
  const { workoutId } = command.payload;
  const workout = findWorkout(model, workoutId);
  if (isRefusal(workout)) return workout;
  const { finishedAt, finishKind } = workout;
  if (finishedAt === null || finishKind === null) {
    return refuse(REFUSAL_REASON.WorkoutNotFinished);
  }
  if (model.getActiveWorkout(model.userId) !== null) {
    return refuse(REFUSAL_REASON.ActiveWorkoutExists);
  }
  const patch = { finishedAt: null, finishKind: null, lifecycleTs: command.clientTs };
  return applied([updateRow(TABLE_NAME.Workouts, workoutId, patch, command)], {
    kind: COMMAND_KIND.FinishWorkout,
    payload: { workoutId, finishedAt, finishKind },
  });
};
