import { TABLE_NAME } from '../../model/table-name';
import { SET_STATUS } from '../../model/workout-constants';
import { REFUSAL_REASON } from '../refusal';
import { COMMAND_KIND } from '../vocabulary';
import type { Applier } from './apply-result';
import { checkNewCardSets, findCardInWorkout, findExercise } from './card-lookups';
import { cardSetChanges, cardSetOf } from './card-rows';
import { isRefusal } from './lookups';
import { applied, deleteRow, refuse, updateRow } from './row-change-builders';

/**
 * "Replace": the card keeps its place, takes the new exercise and its sets. replacedFrom keeps
 * the exercise the card first had and clears when the card returns to it, so the inverse (a
 * replace back with the old sets) restores the card field for field. A card with done sets is
 * never replaced: its log would be lost.
 */
export const applyReplaceExercise: Applier<typeof COMMAND_KIND.ReplaceExercise> = (
  model,
  command,
  clock,
) => {
  const { workoutExerciseId: id, newExerciseId, sets } = command.payload;
  const found = findCardInWorkout(model, id);
  if (isRefusal(found)) return found;
  const exercise = findExercise(model, newExerciseId);
  if (isRefusal(exercise)) return exercise;
  const old = model.getSetsOfExercise(id);
  if (old.some((set) => set.status === SET_STATUS.Done)) {
    return refuse(REFUSAL_REASON.WorkoutExerciseHasDoneSets);
  }
  const refused = checkNewCardSets(model, sets);
  if (refused !== null) return refused;
  const { card } = found;
  const original = card.replacedFromExerciseId ?? card.exerciseId;
  const patch = {
    exerciseId: newExerciseId,
    replacedFromExerciseId: newExerciseId === original ? null : original,
  };
  const changes = [
    ...old.map((set) => deleteRow(TABLE_NAME.Sets, set.id, command)),
    updateRow(TABLE_NAME.WorkoutExercises, id, patch, command),
    ...cardSetChanges(model, command, clock, id, sets),
  ];
  return applied(changes, {
    kind: COMMAND_KIND.ReplaceExercise,
    payload: { workoutExerciseId: id, newExerciseId: card.exerciseId, sets: old.map(cardSetOf) },
  });
};
