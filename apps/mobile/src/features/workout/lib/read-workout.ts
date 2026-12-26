import type { SetsProgress } from '@tally/shared/i18n';
import type { WorkoutExercise, WorkoutSet } from '@tally/shared/model';
import {
  begunCard,
  doneCount,
  hasDoneSet,
  isDone,
  openingCard,
  openingSet,
  type TurnCard,
} from '@tally/shared/workout';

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

export const progressOf = (sets: readonly WorkoutSet[]): SetsProgress => ({
  done: doneCount(sets),
  count: sets.length,
});

/** Of the running workout: the store holds the sets of no other. */
const allSets = (state: AppState): readonly WorkoutSet[] => Object.values(state.workoutSets);

export const readWorkoutProgress = (state: AppState): SetsProgress => progressOf(allSets(state));

/** Whether the running workout can be finished; otherwise it can be cancelled. */
export const selectCanFinish = (state: AppState): boolean => hasDoneSet(allSets(state));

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

/** The set a card was opened or left at, while the card has it. */
const openedSetOf = (
  state: AppState,
  cardId: string,
  openedSetId: string | null,
): WorkoutSet | undefined => readSets(state, cardId).find(({ id }) => id === openedSetId);

/**
 * The set a card is open at: the one it was opened or left at, done or not, and otherwise the one it opens
 * at. Null: every set of it is done, and none was opened.
 */
export const selectOpenSetId = (
  state: AppState,
  workoutId: string,
  cardId: string | null,
  openedSetId: string | null,
): string | null => {
  if (cardId === null) return null;
  const opened = openedSetOf(state, cardId, openedSetId);
  return opened?.id ?? openingSet(readTurnCards(state, workoutId), cardId);
};

/**
 * The set of a card to go on with: the one it is open at, or, while that one is only being corrected, the one
 * it would open at. Null: every set of it is done.
 */
export const readSetToDo = (
  state: AppState,
  workoutId: string,
  cardId: string,
  openedSetId: string | null,
): string | null => {
  const opened = openedSetOf(state, cardId, openedSetId);
  if (opened !== undefined && !isDone(opened)) return opened.id;
  return openingSet(readTurnCards(state, workoutId), cardId);
};

/** Another exercise that is begun and not finished. */
export const selectBegunId = (state: AppState, workoutId: string, openId: string): string | null =>
  begunCard(readTurnCards(state, workoutId), openId);
