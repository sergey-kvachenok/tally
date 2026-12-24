import {
  isRunning,
  type Workout,
  type WorkoutExercise,
  type WorkoutSet,
} from '@tally/shared/model';
import { begunCard, openingSet, type TurnCard, turnNow } from '@tally/shared/workout';

import type { AppState } from '@/lib/store/app-state';

// What the screens of a workout read of the store. A selector of a component returns a stored row or a
// primitive; the lists are for a gesture, or for the hook that compares them.

const NO_IDS: readonly string[] = [];

export const selectRunningWorkout = (state: AppState): Workout | undefined =>
  Object.values(state.workouts).find(isRunning);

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

/** The open card: the one that was opened, while the workout has it, and otherwise the one whose turn it is. */
export const selectOpenCardId = (
  state: AppState,
  workoutId: string,
  openedId: string | null,
): string | null => {
  if (openedId !== null && selectCardIds(state, workoutId).includes(openedId)) return openedId;
  return turnNow(readTurnCards(state, workoutId))?.cardId ?? null;
};

/** The open set of the open card; null: every set of it is done. */
export const selectOpenSetId = (state: AppState, cardId: string | null): string | null =>
  cardId === null ? null : openingSet(readSets(state, cardId));

/** Another exercise that is begun and not finished. */
export const selectBegunId = (state: AppState, workoutId: string, openId: string): string | null =>
  begunCard(readTurnCards(state, workoutId), openId);
