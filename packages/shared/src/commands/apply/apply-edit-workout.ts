import { TABLE_NAME } from '../../model/table-name';
import { REFUSAL_REASON } from '../refusal';
import { COMMAND_KIND } from '../vocabulary';
import type { Applier } from './apply-result';
import { findWorkout, isRefusal } from './lookups';
import { applied, isLater, previousValues, refuse, updateRow } from './row-change-builders';

/**
 * kg/lb toggle, history times: only the given fields change; undo restores them. A running
 * workout has no finish to move, and the finish never comes before the start.
 */
export const applyEditWorkout: Applier<typeof COMMAND_KIND.EditWorkout> = (model, command) => {
  const { workoutId, ...fields } = command.payload;
  const workout = findWorkout(model, workoutId);
  if (isRefusal(workout)) return workout;
  if (fields.finishedAt !== undefined && workout.finishedAt === null) {
    return refuse(REFUSAL_REASON.WorkoutNotFinished);
  }
  const next = { ...workout, ...fields };
  if (next.finishedAt !== null && isLater(next.startedAt, next.finishedAt)) {
    return refuse(REFUSAL_REASON.FinishBeforeStart);
  }
  return applied([updateRow(TABLE_NAME.Workouts, workoutId, fields, command)], {
    kind: COMMAND_KIND.EditWorkout,
    payload: { workoutId, ...previousValues(workout, fields) },
  });
};
