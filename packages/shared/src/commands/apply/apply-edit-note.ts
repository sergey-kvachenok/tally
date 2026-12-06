import { TABLE_NAME } from '../../model/table-name';
import { COMMAND_KIND } from '../vocabulary';
import type { Applier } from './apply-result';
import { findNote, isRefusal } from './lookups';
import { applied, updateRow } from './row-change-builders';

/** New text of a note; undo restores the previous text. */
export const applyEditNote: Applier<typeof COMMAND_KIND.EditNote> = (model, command) => {
  const { noteId, text } = command.payload;
  const note = findNote(model, noteId);
  if (isRefusal(note)) return note;
  return applied([updateRow(TABLE_NAME.Notes, noteId, { text }, command)], {
    kind: COMMAND_KIND.EditNote,
    payload: { noteId, text: note.text },
  });
};
