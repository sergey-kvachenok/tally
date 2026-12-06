import { TABLE_NAME } from '../../model/table-name';
import type { Workout } from '../../model/workout';
import { REFUSAL_REASON } from '../refusal';
import { COMMAND_KIND } from '../vocabulary';
import type { Applier } from './apply-result';
import { applied, newRowClocks, refuse, upsertRow } from './row-change-builders';

/** Creates the active workout on this device; one active workout per account. */
export const applyStartWorkout: Applier<typeof COMMAND_KIND.StartWorkout> = (
  model,
  command,
  clock,
) => {
  const { workoutId, ...fields } = command.payload;
  if (model.getWorkout(workoutId) !== null) return refuse(REFUSAL_REASON.WorkoutExists);
  if (model.getActiveWorkout(model.userId) !== null) {
    return refuse(REFUSAL_REASON.ActiveWorkoutExists);
  }
  const row: Workout = {
    id: workoutId,
    userId: model.userId,
    ...fields,
    finishedAt: null,
    finishKind: null,
    activeDeviceId: command.deviceId,
    deletedAt: null,
    ...newRowClocks(command, clock),
  };
  return applied([upsertRow(TABLE_NAME.Workouts, row, command)], {
    kind: COMMAND_KIND.DiscardWorkout,
    payload: { workoutId },
  });
};
