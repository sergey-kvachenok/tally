import { TABLE_NAME } from '../../model/table-name';
import { REFUSAL_REASON } from '../refusal';
import { COMMAND_KIND } from '../vocabulary';
import type { Applier } from './apply-result';
import { findWorkout, isRefusal } from './lookups';
import { applied, refuse, updateRow } from './row-change-builders';

/** "Continue here": the running workout moves to another device; undo moves it back. */
export const applyClaimWorkout: Applier<typeof COMMAND_KIND.ClaimWorkout> = (model, command) => {
  const { workoutId, activeDeviceId } = command.payload;
  const workout = findWorkout(model, workoutId);
  if (isRefusal(workout)) return workout;
  if (workout.finishedAt !== null) return refuse(REFUSAL_REASON.WorkoutFinished);
  return applied([updateRow(TABLE_NAME.Workouts, workoutId, { activeDeviceId }, command)], {
    kind: COMMAND_KIND.ClaimWorkout,
    payload: { workoutId, activeDeviceId: workout.activeDeviceId },
  });
};
