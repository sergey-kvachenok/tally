import { TABLE_NAME } from '../../model/row-change-tables';
import type { WorkoutExercise, WorkoutSet } from '../../model/workout';
import type { Command } from '../command';
import { type StoredCard, storedCardOf } from '../payloads/workout';
import type { ReadModel } from './read-model';
import type { RowChange } from './row-change';
import { deleteRow, upsertRow } from './row-change-builders';

// A card that enters a workout or leaves it, with its sets. The cards stay at the places 0..n-1
// (decisions/commands.md): the ones after it move by one, so the two are exact inverses.

/** The cards whose place in the list is not the one they have, at the place of the list. */
const moved = (cards: readonly WorkoutExercise[], command: Command): readonly RowChange[] =>
  cards.flatMap((card, position) =>
    card.position === position
      ? []
      : [upsertRow(TABLE_NAME.WorkoutExercises, { ...card, position }, command)],
  );

/** A new card with its sets, each a whole row. */
export const newCard = (
  card: WorkoutExercise,
  sets: readonly Omit<WorkoutSet, 'userId' | 'workoutExerciseId'>[],
  command: Command,
): readonly RowChange[] => {
  const parent = { userId: card.userId, workoutExerciseId: card.id };
  return [
    upsertRow(TABLE_NAME.WorkoutExercises, card, command),
    ...sets.map((set) => upsertRow(TABLE_NAME.WorkoutSets, { ...set, ...parent }, command)),
  ];
};

type Removal = { readonly changes: readonly RowChange[]; readonly removed: readonly StoredCard[] };

/** Takes the cards that `goes` picks out of a workout, and says them as they were stored. */
export const cardsRemoved = (
  model: ReadModel,
  workoutId: string,
  goes: (card: WorkoutExercise) => boolean,
  command: Command,
): Removal => {
  const cards = model.getWorkoutExercises(workoutId);
  const gone = cards.filter(goes);
  if (gone.length === 0) return { changes: [], removed: [] };
  const sets = model.getWorkoutSets(gone.map(({ id }) => id));
  return {
    changes: [
      ...sets.map(({ id }) => deleteRow(TABLE_NAME.WorkoutSets, id, command)),
      ...gone.map(({ id }) => deleteRow(TABLE_NAME.WorkoutExercises, id, command)),
      ...moved(
        cards.filter((card) => !goes(card)),
        command,
      ),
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
  command: Command,
): readonly RowChange[] => {
  if (removed.length === 0) return [];
  const { userId } = model;
  const cards = [...model.getWorkoutExercises(workoutId)];
  const back = removed.map(({ sets, ...card }) => ({ card: { ...card, userId }, sets }));
  for (const { card } of [...back].sort((a, b) => a.card.position - b.card.position)) {
    cards.splice(card.position, 0, card);
  }
  return [
    ...back.flatMap(({ card, sets }) => newCard(card, sets, command)),
    ...moved(cards, command),
  ];
};
