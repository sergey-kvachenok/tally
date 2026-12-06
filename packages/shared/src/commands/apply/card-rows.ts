import type { Note } from '../../model/note';
import type { WorkoutSet } from '../../model/set';
import type { WorkoutExercise } from '../../model/workout';
import { TABLE_NAME } from '../../model/table-name';
import { restOverrunSec } from '../../stats/rest-overrun';
import type { Command } from '../command';
import type { CardContent } from '../payloads/card-content';
import { type CardSet, cardSetSchema } from '../payloads/card-sets';
import type { Clock } from './apply-result';
import type { ReadModel } from './read-model';
import type { RowChange } from './row-change';
import { newRowClocks, updateRow, upsertRow } from './row-change-builders';

// Row builders of the card commands: set rows from payload sets and back, the card note, and
// the position shift that keeps a workout's cards at 0..n-1.

/** Upserts of the sets a card command creates on card `cardId`. */
export const cardSetChanges = (
  model: ReadModel,
  command: Command,
  clock: Clock,
  cardId: string,
  sets: readonly CardSet[],
): RowChange[] =>
  sets.map((set) => {
    const row: WorkoutSet = {
      ...set,
      userId: model.userId,
      workoutExerciseId: cardId,
      restOverrunSec: restOverrunSec(set.plannedRestSec, set.actualRestSec),
      ...newRowClocks(command, clock),
    };
    return upsertRow(TABLE_NAME.Sets, row, command);
  });

const CARD_SET_KEYS = Object.keys(cardSetSchema.shape) as readonly (keyof CardSet)[];

/** A set row as a payload set: what an inverse needs to bring it back exactly. */
export const cardSetOf = (set: WorkoutSet): CardSet =>
  Object.fromEntries(CARD_SET_KEYS.map((key) => [key, set[key]])) as CardSet;

/** The note of one card, if it has one. */
export const cardNoteOf = (
  model: ReadModel,
  card: { readonly id: string; readonly workoutId: string },
): Note | null =>
  model.getNotesOfWorkout(card.workoutId).find((note) => note.workoutExerciseId === card.id) ??
  null;

/**
 * Position updates of the other cards when one card enters at `position` (delta +1: cards at
 * or after it move down) or leaves it (delta -1: cards after it move up).
 */
export const shiftCards = (
  model: ReadModel,
  command: Command,
  move: { readonly workoutId: string; readonly position: number; readonly delta: 1 | -1 },
): RowChange[] =>
  model
    .getExercisesOfWorkout(move.workoutId)
    .filter((card) =>
      move.delta === 1 ? card.position >= move.position : card.position > move.position,
    )
    .map((card) =>
      updateRow(
        TABLE_NAME.WorkoutExercises,
        card.id,
        { position: card.position + move.delta },
        command,
      ),
    );

/** The upsert of a card's note when a card command brings one. */
export const cardNoteChanges = (
  model: ReadModel,
  command: Command,
  clock: Clock,
  card: { readonly id: string; readonly workoutId: string },
  note: CardContent['note'],
): RowChange[] =>
  note === null
    ? []
    : [
        upsertRow(
          TABLE_NAME.Notes,
          {
            id: note.noteId,
            userId: model.userId,
            workoutId: card.workoutId,
            workoutExerciseId: card.id,
            text: note.text,
            ...newRowClocks(command, clock),
          },
          command,
        ),
      ];

/**
 * A card as a card command carries it, for an inverse: its fields and, with `children`, its
 * sets and note as the model has them (without: none, for a card whose children stay).
 */
export const cardContentOf = (
  model: ReadModel,
  card: WorkoutExercise,
  children: boolean,
): CardContent => {
  const note = children ? cardNoteOf(model, card) : null;
  return {
    workoutExerciseId: card.id,
    exerciseId: card.exerciseId,
    plannedPosition: card.plannedPosition,
    status: card.status,
    skipReason: card.skipReason,
    skippedAt: card.skippedAt,
    restSec: card.restSec,
    supersetGroupId: card.supersetGroupId,
    sets: children ? model.getSetsOfExercise(card.id).map(cardSetOf) : [],
    note: note === null ? null : { noteId: note.id, text: note.text },
  };
};
