import type { WorkoutSet } from '../../model/set';
import { SET_STATUS } from '../../model/workout-constants';
import { restOverrunSec } from '../../stats/rest-overrun';
import type { Command } from '../command';
import type { AddSetPayload } from '../payloads/add-set';
import type { Clock } from './apply-result';
import type { ReadModel } from './read-model';
import { newRowClocks } from './row-change-builders';

type SetPlan = Omit<AddSetPayload, 'setId' | 'workoutExerciseId'>;

/** A pending set row from its plan: no values, not started (AddSet, the undo of "Start new"). */
export const pendingSetRow = (
  model: ReadModel,
  command: Command,
  clock: Clock,
  set: { readonly id: string; readonly workoutExerciseId: string; readonly plan: SetPlan },
): WorkoutSet => ({
  id: set.id,
  userId: model.userId,
  workoutExerciseId: set.workoutExerciseId,
  ...set.plan,
  status: SET_STATUS.Pending,
  weightKg: null,
  reps: null,
  seconds: null,
  distanceM: null,
  rpe: null,
  inputValue: null,
  startedAt: null,
  doneAt: null,
  actualRestSec: null,
  restOverrunSec: restOverrunSec(set.plan.plannedRestSec, null),
  ...newRowClocks(command, clock),
});
