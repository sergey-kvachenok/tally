import { TABLE_NAME } from '../../model/table-name';
import { SET_STATUS } from '../../model/workout-constants';
import { REFUSAL_REASON } from '../refusal';
import type { COMMAND_KIND } from '../vocabulary';
import type { Applier } from './apply-result';
import { findWorkout, isRefusal } from './lookups';
import { applied, deleteRow, refuse } from './row-change-builders';

/**
 * Deletes a running workout that has no done set ("Start new"), with its cards and sets.
 * Children are deleted explicitly so every consumer converges without relying on cascades.
 */
export const applyDiscardWorkout: Applier<typeof COMMAND_KIND.DiscardWorkout> = (
  model,
  command,
) => {
  const { workoutId } = command.payload;
  const workout = findWorkout(model, workoutId);
  if (isRefusal(workout)) return workout;
  if (workout.finishedAt !== null) return refuse(REFUSAL_REASON.WorkoutFinished);
  const cards = model.getExercisesOfWorkout(workoutId);
  const sets = cards.flatMap((card) => model.getSetsOfExercise(card.id));
  if (sets.some((set) => set.status === SET_STATUS.Done)) {
    return refuse(REFUSAL_REASON.WorkoutHasDoneSets);
  }
  return applied([
    ...sets.map((set) => deleteRow(TABLE_NAME.Sets, set.id, command)),
    ...cards.map((card) => deleteRow(TABLE_NAME.WorkoutExercises, card.id, command)),
    deleteRow(TABLE_NAME.Workouts, workoutId, command),
  ]);
};
