import { TABLE_NAME } from '../../model/table-name';
import type { Workout } from '../../model/workout';
import { REFUSAL_REASON } from '../refusal';
import { COMMAND_KIND } from '../vocabulary';
import type { Applier } from './apply-result';
import { closeReplacedWorkout } from './close-replaced-workout';
import { replacedWorkoutOf } from './replaced-workout-of';
import { applied, newRowClocks, refuse, upsertRow } from './row-change-builders';

/**
 * Creates the active workout on this device; one active workout per account. A running
 * workout is closed only when the payload `replaces` it ("Start new", closeReplacedWorkout).
 */
export const applyStartWorkout: Applier<typeof COMMAND_KIND.StartWorkout> = (
  model,
  command,
  clock,
) => {
  const { workoutId, replaces, ...fields } = command.payload;
  if (model.getWorkout(workoutId) !== null) return refuse(REFUSAL_REASON.WorkoutExists);
  const active = model.getActiveWorkout(model.userId);
  if (active !== null && active.id !== replaces) {
    return refuse(REFUSAL_REASON.ActiveWorkoutExists);
  }
  const closed = active === null ? [] : closeReplacedWorkout(model, command, active);
  const row: Workout = {
    id: workoutId,
    userId: model.userId,
    ...fields,
    finishedAt: null,
    finishKind: null,
    lifecycleTs: command.clientTs,
    activeDeviceId: command.deviceId,
    deletedAt: null,
    ...newRowClocks(command, clock),
  };
  // Undo of "Start new" brings the replaced workout back whole (decisions/commands.md).
  const replaced = active === null ? {} : { replaced: replacedWorkoutOf(model, active) };
  return applied([...closed, upsertRow(TABLE_NAME.Workouts, row, command)], {
    kind: COMMAND_KIND.DiscardWorkout,
    payload: { workoutId, ...replaced },
  });
};
