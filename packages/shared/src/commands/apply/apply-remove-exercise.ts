import { TABLE_NAME } from '../../model/table-name';
import { COMMAND_KIND } from '../vocabulary';
import type { Applier } from './apply-result';
import { findCardInWorkout } from './card-lookups';
import { cardNoteOf, cardSetOf, shiftCards } from './card-rows';
import { clearDraft } from './draft-rows';
import { isRefusal } from './lookups';
import { applied, deleteRow } from './row-change-builders';

/**
 * "⋯ → Remove": the card goes with its sets and note (and the draft on it); undo puts the card,
 * its sets and note back in place.
 */
export const applyRemoveExercise: Applier<typeof COMMAND_KIND.RemoveExercise> = (
  model,
  command,
) => {
  const found = findCardInWorkout(model, command.payload.workoutExerciseId);
  if (isRefusal(found)) return found;
  const { card } = found;
  const sets = model.getSetsOfExercise(card.id);
  const note = cardNoteOf(model, card);
  const changes = [
    ...(note === null ? [] : [deleteRow(TABLE_NAME.Notes, note.id, command)]),
    ...sets.map((set) => deleteRow(TABLE_NAME.Sets, set.id, command)),
    deleteRow(TABLE_NAME.WorkoutExercises, card.id, command),
    ...shiftCards(model, command, {
      workoutId: card.workoutId,
      position: card.position,
      delta: -1,
    }),
    ...clearDraft(model, command, card.workoutId, (draft) => draft.workoutExerciseId === card.id),
  ];
  return applied(changes, {
    kind: COMMAND_KIND.AddExercise,
    payload: {
      workoutExerciseId: card.id,
      workoutId: card.workoutId,
      exerciseId: card.exerciseId,
      position: card.position,
      plannedPosition: card.plannedPosition,
      status: card.status,
      skipReason: card.skipReason,
      skippedAt: card.skippedAt,
      restSec: card.restSec,
      supersetGroupId: card.supersetGroupId,
      replacedFromExerciseId: card.replacedFromExerciseId,
      sets: sets.map(cardSetOf),
      note: note === null ? null : { noteId: note.id, text: note.text },
    },
  });
};
