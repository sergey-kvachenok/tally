import { z } from 'zod';

import { noteSchema } from '../../model/note';

// Notes (0008): the workout note (workoutExerciseId null) or one card's note; one of each.

/** AddNote; also the inverse of DeleteNote, so it carries the whole note. */
export const addNotePayloadSchema = z.strictObject({
  noteId: noteSchema.shape.id,
  ...noteSchema.pick({ workoutId: true, workoutExerciseId: true, text: true }).shape,
});
export type AddNotePayload = z.infer<typeof addNotePayloadSchema>;

/** EditNote: new text; clearing a note is DeleteNote. */
export const editNotePayloadSchema = z.strictObject({
  noteId: noteSchema.shape.id,
  text: noteSchema.shape.text,
});
export type EditNotePayload = z.infer<typeof editNotePayloadSchema>;

/** DeleteNote: the note id is the whole payload. */
export const noteRefPayloadSchema = z.strictObject({ noteId: noteSchema.shape.id });
export type NoteRefPayload = z.infer<typeof noteRefPayloadSchema>;
