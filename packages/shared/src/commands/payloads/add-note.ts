import { z } from 'zod';

import { noteSchema } from '../../model/note';

/**
 * AddNote: the workout note (workoutExerciseId null) or one card's note, one of each per
 * workout. Also the inverse of DeleteNote, so it carries the whole note.
 */
export const addNotePayloadSchema = z.strictObject({
  noteId: noteSchema.shape.id,
  ...noteSchema.pick({ workoutId: true, workoutExerciseId: true, text: true }).shape,
});
export type AddNotePayload = z.infer<typeof addNotePayloadSchema>;
