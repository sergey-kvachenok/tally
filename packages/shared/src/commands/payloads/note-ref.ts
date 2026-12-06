import { z } from 'zod';

import { noteSchema } from '../../model/note';

/** DeleteNote: the note id is the whole payload; the inverse is a whole-note AddNote. */
export const noteRefPayloadSchema = z.strictObject({ noteId: noteSchema.shape.id });
export type NoteRefPayload = z.infer<typeof noteRefPayloadSchema>;
