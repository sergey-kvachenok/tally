import { z } from 'zod';

import { noteSchema } from '../../model/note';

/** EditNote: new text; clearing a note is DeleteNote. */
export const editNotePayloadSchema = z.strictObject({
  noteId: noteSchema.shape.id,
  text: noteSchema.shape.text,
});
export type EditNotePayload = z.infer<typeof editNotePayloadSchema>;
