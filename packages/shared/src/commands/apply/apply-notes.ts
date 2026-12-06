import { TABLE_NAME } from '../../model/table-name';
import type { Note } from '../../model/note';
import type { CommandOf } from '../command';
import { REFUSAL_REASON } from '../refusal';
import { COMMAND_KIND } from '../vocabulary';
import type { ApplyRefusal, Applier } from './apply-result';
import { findCard, findWorkout, isRefusal } from './lookups';
import type { ReadModel } from './read-model';
import {
  applied,
  deleteRow,
  newRowClocks,
  refuse,
  updateRow,
  upsertRow,
} from './row-change-builders';

// Notes: one workout note (workoutExerciseId null) and one note per card. Add, edit and
// delete undo each other; a delete's inverse carries the whole note.

const findNote = (model: ReadModel, id: string): Note | ApplyRefusal =>
  model.getNote(id) ?? refuse(REFUSAL_REASON.NoteNotFound);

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

export const applyEditNote: Applier<typeof COMMAND_KIND.EditNote> = (model, command) => {
  const { noteId, text } = command.payload;
  const note = findNote(model, noteId);
  if (isRefusal(note)) return note;
  return applied([updateRow(TABLE_NAME.Notes, noteId, { text }, command)], {
    kind: COMMAND_KIND.EditNote,
    payload: { noteId, text: note.text },
  });
};

export const applyDeleteNote: Applier<typeof COMMAND_KIND.DeleteNote> = (model, command) => {
  const note = findNote(model, command.payload.noteId);
  if (isRefusal(note)) return note;
  const { id, workoutId, workoutExerciseId, text } = note;
  return applied([deleteRow(TABLE_NAME.Notes, id, command)], {
    kind: COMMAND_KIND.AddNote,
    payload: { noteId: id, workoutId, workoutExerciseId, text },
  });
};
