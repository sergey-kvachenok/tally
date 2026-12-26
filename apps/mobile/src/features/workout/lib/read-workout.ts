import type { WorkoutExercise, WorkoutSet } from '@tally/shared/model';
import { begunCard, isDone, openingCard, openingSet, type TurnCard } from '@tally/shared/workout';

import type { AppState } from '@/lib/store/app-state';

// What the screens of a workout read of the store. A selector of a component returns a stored row or a
// primitive; the lists are for a gesture, or for the hook that compares them.

const NO_IDS: readonly string[] = [];

/** The cards of a workout in their order. */
export const selectCardIds = (state: AppState, workoutId: string): readonly string[] =>
  state.workoutExerciseIds[workoutId] ?? NO_IDS;

export const selectCard = (state: AppState, id: string): WorkoutExercise | undefined =>
  state.workoutExercises[id];

/** The sets of a card in their order; a new list each time. */
export const readSets = (state: AppState, cardId: string): readonly WorkoutSet[] =>
  (state.workoutSetIds[cardId] ?? NO_IDS).flatMap((id) => state.workoutSets[id] ?? []);

/** The cards of a workout as their turns are counted; a new list each time. */
export const readTurnCards = (state: AppState, workoutId: string): readonly TurnCard[] =>
  selectCardIds(state, workoutId).map((id) => ({ id, sets: readSets(state, id) }));

/** The open card: the one that was opened, while the workout has it, and otherwise the one it opens at. */
export const selectOpenCardId = (
  state: AppState,
  workoutId: string,
  openedId: string | null,
): string | null => {
  if (openedId !== null && selectCardIds(state, workoutId).includes(openedId)) return openedId;
  return openingCard(readTurnCards(state, workoutId));
};

/**
 * The set a card is open at: the one it was opened or left at, while that one is not done, and otherwise
 * the one it opens at. Null: every set of it is done.
 */
export const selectOpenSetId = (
  state: AppState,
  workoutId: string,
  cardId: string | null,
  openedSetId: string | null,
): string | null => {
  if (cardId === null) return null;
  const opened = readSets(state, cardId).find(({ id }) => id === openedSetId);
  if (opened !== undefined && !isDone(opened)) return opened.id;
  return openingSet(readTurnCards(state, workoutId), cardId);
};

/** Another exercise that is begun and not finished. */
export const selectBegunId = (state: AppState, workoutId: string, openId: string): string | null =>
  begunCard(readTurnCards(state, workoutId), openId);
