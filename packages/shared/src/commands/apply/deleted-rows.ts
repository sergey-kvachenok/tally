import { TABLE_NAME, type TableName } from '../../model/table-name';
import type { Command } from '../command';
import { COMMAND_KIND } from '../vocabulary';
import { cardNoteOf } from './card-rows';
import type { ReadModel } from './read-model';

// The server rows a command deletes when it applies there, named from its payload and the
// local model. A phone that cannot apply another device's applied command (a local refusal)
// fetches these rows again by id, so a delete the server made reaches it even though table
// pulls never see deleted rows (decisions/offline.md).

export type RowRef = { readonly table: TableName; readonly id: string };

/** A card with its sets and note, as the phone knows them. */
const cardRows = (model: ReadModel, cardId: string): RowRef[] => {
  const card = model.getWorkoutExercise(cardId);
  const sets = model
    .getSetsOfExercise(cardId)
    .map((set) => ({ table: TABLE_NAME.Sets, id: set.id }));
  const note = card === null ? null : cardNoteOf(model, card);
  return [
    { table: TABLE_NAME.WorkoutExercises, id: cardId },
    ...sets,
    ...(note === null ? [] : [{ table: TABLE_NAME.Notes, id: note.id }]),
  ];
};

/** A workout with its cards (sets, note) and notes, each row named once. */
const workoutRows = (model: ReadModel, workoutId: string): RowRef[] => {
  const cards = model.getExercisesOfWorkout(workoutId).flatMap((card) => cardRows(model, card.id));
  const notes = model
    .getNotesOfWorkout(workoutId)
    .map((n) => ({ table: TABLE_NAME.Notes, id: n.id }));
  const rows = [{ table: TABLE_NAME.Workouts, id: workoutId }, ...cards, ...notes];
  // A card's note is both a card row and a workout note: name it once.
  return [...new Map(rows.map((row) => [`${row.table}:${row.id}`, row])).values()];
};

/** Rows a command may delete on the server; empty for kinds that delete nothing. */
export const deletedRowsOf = (model: ReadModel, command: Command): readonly RowRef[] => {
  switch (command.kind) {
    case COMMAND_KIND.DeleteSet:
      return [{ table: TABLE_NAME.Sets, id: command.payload.setId }];
    case COMMAND_KIND.DeleteNote:
      return [{ table: TABLE_NAME.Notes, id: command.payload.noteId }];
    case COMMAND_KIND.RemoveExercise:
      return cardRows(model, command.payload.workoutExerciseId);
    case COMMAND_KIND.ReplaceExercise:
      // A finished workout moves the sets instead: their refetch finds them on the new card.
      return cardRows(model, command.payload.workoutExerciseId);
    case COMMAND_KIND.DiscardWorkout:
      return workoutRows(model, command.payload.workoutId);
    case COMMAND_KIND.StartWorkout: {
      // "Start new" deletes the workout it replaces when that has no done set.
      const { replaces } = command.payload;
      return replaces === undefined ? [] : workoutRows(model, replaces);
    }
    default:
      return [];
  }
};
