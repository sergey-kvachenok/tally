import type { Note } from '../../model/note';
import { TABLE_NAME } from '../../model/table-name';
import type { CommandOf } from '../command';
import { REFUSAL_REASON } from '../refusal';
import { COMMAND_KIND } from '../vocabulary';
import type { ApplyRefusal, Applier } from './apply-result';
import { findCard, findWorkout, isRefusal } from './lookups';
import type { ReadModel } from './read-model';
import { applied, newRowClocks, refuse, upsertRow } from './row-change-builders';

/** A new note needs its workout, a free id, a card of that workout and a free slot. */
const checkNewNote = (
  model: ReadModel,
  { payload: p }: CommandOf<typeof COMMAND_KIND.AddNote>,
): ApplyRefusal | null => {
  const workout = findWorkout(model, p.workoutId);
  if (isRefusal(workout)) return workout;
  if (model.getNote(p.noteId) !== null) return refuse(REFUSAL_REASON.NoteExists);
  if (p.workoutExerciseId !== null) {
    const card = findCard(model, p.workoutExerciseId);
    if (isRefusal(card)) return card;
    if (card.workoutId !== p.workoutId) return refuse(REFUSAL_REASON.WorkoutExerciseMismatch);
  }
  const taken = model
    .getNotesOfWorkout(p.workoutId)
    .some((note) => note.workoutExerciseId === p.workoutExerciseId);
  return taken ? refuse(REFUSAL_REASON.NoteSlotTaken) : null;
};

/** "Note": the workout note or a card's note; undo deletes it. */
export const applyAddNote: Applier<typeof COMMAND_KIND.AddNote> = (model, command, clock) => {
  const refused = checkNewNote(model, command);
  if (refused !== null) return refused;
  const { noteId, ...fields } = command.payload;
  const row: Note = {
    id: noteId,
    userId: model.userId,
    ...fields,
    ...newRowClocks(command, clock),
  };
  return applied([upsertRow(TABLE_NAME.Notes, row, command)], {
    kind: COMMAND_KIND.DeleteNote,
    payload: { noteId },
  });
};
