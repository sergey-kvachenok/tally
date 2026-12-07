import type { Note, WorkoutExercise, WorkoutSet } from '@tally/shared/model';

import type { WorkoutProjection } from './app-state';

// Lists built from the normalized store for gesture-time code (actions, previews) and for
// memoized derived selectors. Hot-path components subscribe to single entities instead.

const NO_SETS: readonly WorkoutSet[] = [];

/** Cards of the active workout by position. */
export const cardsOf = (state: WorkoutProjection): readonly WorkoutExercise[] =>
  state.cardIds.flatMap((id) => {
    const card = state.cardsById[id];
    return card === undefined ? [] : [card];
  });

/** Sets of one card by number. */
export const setsOf = (state: WorkoutProjection, cardId: string): readonly WorkoutSet[] => {
  const ids = state.setIdsByCard[cardId];
  if (ids === undefined) return NO_SETS;
  return ids.flatMap((id) => {
    const set = state.setsById[id];
    return set === undefined ? [] : [set];
  });
};

/** Sets of every card, keyed by card id. */
export const setsByCardOf = (
  state: WorkoutProjection,
): Readonly<Record<string, readonly WorkoutSet[]>> =>
  Object.fromEntries(state.cardIds.map((id) => [id, setsOf(state, id)]));

/** Notes of the active workout. */
export const notesOf = (state: WorkoutProjection): readonly Note[] =>
  Object.values(state.notesById);
