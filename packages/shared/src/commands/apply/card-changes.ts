import { TABLE_NAME } from '../../model/row-change-tables';
import type { WorkoutExercise, WorkoutSet } from '../../model/workout';
import { type StoredCard, storedCardOf } from '../payloads/workout';
import { movedToPlace, withRowsBack } from './place-changes';
import type { ReadModel } from './read-model';
import type { RowChange } from './row-change';
import { deleteRow, insertRow, upsertRow } from './row-change-builders';

// A card that enters a workout or leaves it, with its sets.

const moved = (cards: readonly WorkoutExercise[]): readonly RowChange[] =>
  movedToPlace(cards).map((card) => upsertRow(TABLE_NAME.WorkoutExercises, card));

/** A new card with its sets, each a whole row. */
export const newCard = (
  card: WorkoutExercise,
  sets: readonly Omit<WorkoutSet, 'workoutExerciseId'>[],
): readonly RowChange[] => {
  const parent = { workoutExerciseId: card.id };
  return [
    insertRow(TABLE_NAME.WorkoutExercises, card),
    ...sets.map((set) => insertRow(TABLE_NAME.WorkoutSets, { ...set, ...parent })),
  ];
};

type Removal = { readonly changes: readonly RowChange[]; readonly removed: readonly StoredCard[] };

/** Takes the cards that `goes` picks out of a workout, and says them as they were stored. */
export const cardsRemoved = (
  model: ReadModel,
  workoutId: string,
  goes: (card: WorkoutExercise) => boolean,
): Removal => {
  const cards = model.getWorkoutExercises(workoutId);
  const gone = cards.filter(goes);
  if (gone.length === 0) return { changes: [], removed: [] };
  const sets = model.getWorkoutSets(gone.map(({ id }) => id));
  return {
    changes: [
      ...sets.map(({ id }) => deleteRow(TABLE_NAME.WorkoutSets, id)),
      ...gone.map(({ id }) => deleteRow(TABLE_NAME.WorkoutExercises, id)),
      ...moved(cards.filter((card) => !goes(card))),
    ],
    removed: gone.map((card) =>
      storedCardOf(
        card,
        sets.filter(({ workoutExerciseId }) => workoutExerciseId === card.id),
      ),
    ),
  };
};

/** Puts removed cards of one workout back, each at its place. */
export const cardsRestored = (
  model: ReadModel,
  workoutId: string,
  removed: readonly StoredCard[],
): readonly RowChange[] => {
  if (removed.length === 0) return [];
  const back = removed.map(({ sets, ...card }) => ({ card, sets }));
  const cards = withRowsBack(
    model.getWorkoutExercises(workoutId),
    back.map(({ card }) => card),
  );
  return [...back.flatMap(({ card, sets }) => newCard(card, sets)), ...moved(cards)];
};
