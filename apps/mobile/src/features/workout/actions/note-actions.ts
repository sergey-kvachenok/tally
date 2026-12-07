import { COMMAND_KIND } from '@tally/shared/commands';
import { notesOf } from '@/lib/store/views';

import { UI, type WorkoutActionDeps } from './action-deps';

const K = COMMAND_KIND;

/**
 * A note's text after editing: a new note (AddNote), a changed one (EditNote), an emptied one
 * (DeleteNote, with "Undo"). cardId null = the workout's own note.
 */
export const createNoteActions = (deps: WorkoutActionDeps) => ({
  saveNote: (cardId: string | null, text: string) => {
    const state = deps.getState();
    const workout = state.workout;
    if (workout === null) return null;
    const note = notesOf(state).find((n) => n.workoutExerciseId === cardId) ?? null;
    const trimmed = text.trim();
    if (note === null) {
      if (trimmed === '') return null;
      return deps.dispatch({
        kind: K.AddNote,
        source: UI,
        payload: ({ newId }) => ({
          noteId: newId(),
          workoutId: workout.id,
          workoutExerciseId: cardId,
          text: trimmed,
        }),
      });
    }
    if (trimmed === note.text) return null;
    return trimmed === ''
      ? deps.dispatch({ kind: K.DeleteNote, source: UI, payload: { noteId: note.id } })
      : deps.dispatch({
          kind: K.EditNote,
          source: UI,
          payload: { noteId: note.id, text: trimmed },
        });
  },
});
