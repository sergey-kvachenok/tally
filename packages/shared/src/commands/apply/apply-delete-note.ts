import { TABLE_NAME } from '../../model/table-name';
import { COMMAND_KIND } from '../vocabulary';
import type { Applier } from './apply-result';
import { findNote, isRefusal } from './lookups';
import { applied, deleteRow } from './row-change-builders';

/** Delete a note at once; undo brings the whole note back. */
export const applyDeleteNote: Applier<typeof COMMAND_KIND.DeleteNote> = (model, command) => {
  const note = findNote(model, command.payload.noteId);
  if (isRefusal(note)) return note;
  const { id, workoutId, workoutExerciseId, text } = note;
  return applied([deleteRow(TABLE_NAME.Notes, id, command)], {
    kind: COMMAND_KIND.AddNote,
    payload: { noteId: id, workoutId, workoutExerciseId, text },
  });
};
