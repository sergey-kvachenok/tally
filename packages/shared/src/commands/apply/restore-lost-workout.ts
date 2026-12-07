import { TABLE_NAME } from '../../model/table-name';
import type { Workout } from '../../model/workout';
import { FINISH_KIND } from '../../model/workout-constants';
import type { CommandOf } from '../command';
import type { LostSet } from '../payloads/lost-set';
import { REFUSAL_REASON } from '../refusal';
import { COMMAND_KIND } from '../vocabulary';
import type { ApplyRefusal, Clock } from './apply-result';
import type { ReadModel } from './read-model';
import type { RowChange } from './row-change';
import { isLater, newRowClocks, refuse, updateRow, upsertRow } from './row-change-builders';

// The workout a lost set returns into (decisions/commands.md). A LogSet whose workout another
// device discarded brings it back finished automatically (finishedAt = doneAt, held by this
// device), so the running workout of the other device stays the only active one. Later LogSets
// of this device land in it while finished, moving finishedAt to the last doneAt.

type SetCommand = CommandOf<typeof COMMAND_KIND.LogSet | typeof COMMAND_KIND.EditSet>;
type LogSetCommand = CommandOf<typeof COMMAND_KIND.LogSet>;

/** A workout brought back for this device's sets: closed automatically, held by the device. */
const isBroughtBackFor = (workout: Workout, command: SetCommand): boolean =>
  workout.finishKind === FINISH_KIND.Auto && workout.activeDeviceId === command.deviceId;

const bringBack = (
  model: ReadModel,
  command: LogSetCommand,
  restore: LostSet,
  clock: Clock,
): RowChange[] | ApplyRefusal => {
  const { doneAt } = command.payload;
  if (isLater(restore.workout.startedAt, doneAt)) return refuse(REFUSAL_REASON.FinishBeforeStart);
  const row: Workout = {
    id: restore.workoutId,
    userId: model.userId,
    ...restore.workout,
    finishedAt: doneAt,
    finishKind: FINISH_KIND.Auto,
    activeDeviceId: command.deviceId,
    deletedAt: null,
    ...newRowClocks(command, clock),
  };
  return [upsertRow(TABLE_NAME.Workouts, row, command)];
};

/**
 * The rows that ready the lost set's workout: none when it can take the set as it is, the
 * workout itself when a LogSet finds it discarded, a later finishedAt when a LogSet lands in a
 * workout brought back for this device. EditSet may restore into history, never a workout.
 */
export const workoutForLostSet = (
  model: ReadModel,
  command: SetCommand,
  restore: LostSet,
  clock: Clock,
): RowChange[] | ApplyRefusal => {
  const workout = model.getWorkout(restore.workoutId);
  if (workout === null && command.kind === COMMAND_KIND.LogSet) {
    return bringBack(model, command, restore, clock);
  }
  if (workout?.deletedAt !== null) {
    return refuse(REFUSAL_REASON.WorkoutNotFound);
  }
  if (command.kind !== COMMAND_KIND.LogSet || workout.finishedAt === null) return [];
  if (!isBroughtBackFor(workout, command)) return refuse(REFUSAL_REASON.WorkoutFinished);
  const { doneAt } = command.payload;
  return isLater(doneAt, workout.finishedAt)
    ? [updateRow(TABLE_NAME.Workouts, workout.id, { finishedAt: doneAt }, command)]
    : [];
};
