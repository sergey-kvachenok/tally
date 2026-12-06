import { TABLE_NAME } from '../../model/table-name';
import { SET_STATUS } from '../../model/workout-constants';
import { REFUSAL_REASON } from '../refusal';
import type { COMMAND_KIND } from '../vocabulary';
import type { Applier } from './apply-result';
import { clearDraft } from './draft-rows';
import { checkNotWrittenLater, findWorkout, isRefusal } from './lookups';
import { applied, deleteRow, refuse } from './row-change-builders';

/**
 * Deletes a running workout that has no done set ("Start new"), with its cards, sets, notes
 * and the phone's draft. Children are deleted explicitly so every consumer converges without
 * relying on cascades (the phone's SQLite has no foreign keys on).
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
  const notes = model.getNotesOfWorkout(workoutId);
  const later = checkNotWrittenLater(command, [workout, ...cards, ...sets, ...notes]);
  if (later !== null) return later;
  return applied([
    ...notes.map((note) => deleteRow(TABLE_NAME.Notes, note.id, command)),
    ...sets.map((set) => deleteRow(TABLE_NAME.Sets, set.id, command)),
    ...cards.map((card) => deleteRow(TABLE_NAME.WorkoutExercises, card.id, command)),
    deleteRow(TABLE_NAME.Workouts, workoutId, command),
    ...clearDraft(model, command, workoutId),
  ]);
};
