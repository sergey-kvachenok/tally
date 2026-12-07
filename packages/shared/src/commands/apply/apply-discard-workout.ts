import { SET_STATUS } from '../../model/workout-constants';
import { REFUSAL_REASON } from '../refusal';
import type { COMMAND_KIND } from '../vocabulary';
import type { Applier } from './apply-result';
import { bringBackReplaced } from './bring-back-replaced';
import { workoutDeletion } from './close-replaced-workout';
import { checkNotWrittenLater, findWorkout, isRefusal } from './lookups';
import { applied, refuse } from './row-change-builders';

/**
 * Deletes a running workout that has no done set (the undo of a start), with its cards, sets,
 * notes and the phone's draft (workoutDeletion). `replaced`: the workout that start replaced
 * runs again (bringBackReplaced).
 */
export const applyDiscardWorkout: Applier<typeof COMMAND_KIND.DiscardWorkout> = (
  model,
  command,
  clock,
) => {
  const { workoutId, replaced } = command.payload;
  const workout = findWorkout(model, workoutId);
  if (isRefusal(workout)) return workout;
  if (workout.finishedAt !== null) return refuse(REFUSAL_REASON.WorkoutFinished);
  const cards = model.getExercisesOfWorkout(workoutId);
  const sets = cards.flatMap((card) => model.getSetsOfExercise(card.id));
  if (sets.some((set) => set.status === SET_STATUS.Done)) {
    return refuse(REFUSAL_REASON.WorkoutHasDoneSets);
  }
  const notes = model.getNotesOfWorkout(workoutId);
  const later = checkNotWrittenLater(command, [workout, ...cards, ...sets, ...notes]);
  if (later !== null) return later;
  const back = replaced === undefined ? [] : bringBackReplaced(model, command, clock, replaced);
  if (isRefusal(back)) return back;
  return applied([...workoutDeletion(model, command, workoutId), ...back]);
};
