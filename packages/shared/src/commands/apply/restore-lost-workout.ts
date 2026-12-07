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
// device), so the running workout of the other device stays the only active one. A LogSet in
// any finished workout moves finishedAt to a later doneAt (finishAfterLog).

type SetCommand = CommandOf<typeof COMMAND_KIND.LogSet | typeof COMMAND_KIND.EditSet>;
type LogSetCommand = CommandOf<typeof COMMAND_KIND.LogSet>;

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
 * The rows that ready the lost set's workout: none when it is there (running, finished, or
 * in the trash for a LogSet), the workout itself when a LogSet finds it discarded. EditSet
 * never brings a workout back.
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
  if (workout === null) return refuse(REFUSAL_REASON.WorkoutNotFound);
  // A LogSet writes into a workout in the trash; EditSet does not.
  const inTrash = workout.deletedAt !== null && command.kind !== COMMAND_KIND.LogSet;
  return inTrash ? refuse(REFUSAL_REASON.WorkoutNotFound) : [];
};

/**
 * A set done in a finished workout (another phone finished, closed or discarded it meanwhile)
 * is never lost: finishedAt moves to its doneAt when that is later, whatever the finish kind
 * and whichever device holds the workout.
 */
export const finishAfterLog = (
  model: ReadModel,
  command: LogSetCommand,
  workoutId: string,
): RowChange[] => {
  const workout = model.getWorkout(workoutId);
  const { doneAt } = command.payload;
  if (workout?.finishedAt == null || !isLater(doneAt, workout.finishedAt)) return [];
  // Not a write to the workout's lifecycle: its clock stays, so a finish or an undo of
  // "Start new" compares with the commands that did write it (decisions/commands.md).
  const patch = { finishedAt: doneAt };
  return [
    { ...updateRow(TABLE_NAME.Workouts, workoutId, patch, command), clientTs: workout.clientTs },
  ];
};
