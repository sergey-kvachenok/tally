import { isRunning, type NamedExercise, namedExerciseOf, type Workout } from '@tally/shared/model';
import { doneCount, isCardOfOwn } from '@tally/shared/workout';

import type { AppState } from './app-state';

// Selectors return slices of the state or primitives, so the result is referentially stable
// while its inputs are unchanged (store writes share unchanged objects).

export const selectSettings = (state: AppState) => state.settings;
/** The user's own exercises by id. */
export const selectOwnExercises = (state: AppState) => state.exercises;
/** How a row names the exercise of the library with this id. */
export const readNamedExercise = (state: AppState, id: string): NamedExercise =>
  namedExerciseOf(id, id in selectOwnExercises(state));
export const selectLocale = (state: AppState) => state.settings?.locale;

/** The user's edit of the exercise of the catalog. */
export const selectCatalogEdit = (
  state: AppState,
  slug: string,
): AppState['exerciseEdits'][string] | undefined =>
  Object.values(state.exerciseEdits).find(({ exerciseSlug }) => exerciseSlug === slug);

/** The sets of an own exercise, in their order; a new list each time, for a gesture or a screen that opens. */
export const readOwnSets = (state: AppState, id: string) =>
  (state.exerciseSetIds[id] ?? []).flatMap((setId) => state.exerciseSets[setId] ?? []);

/** The sets the user gave an exercise of the catalog, the same way; none without an edit. */
export const readCatalogEditSets = (state: AppState, slug: string) =>
  (state.exerciseEditSetIds[selectCatalogEdit(state, slug)?.id ?? ''] ?? []).flatMap(
    (setId) => state.exerciseEditSets[setId] ?? [],
  );

export const selectRunningWorkout = (state: AppState): Workout | undefined =>
  Object.values(state.workouts).find(isRunning);

/**
 * How many done sets of the user's own exercise go from the running workout when it is deleted; null: the
 * exercise is not in it.
 */
export const selectDoneInRunning = (state: AppState, exerciseId: string): number | null => {
  const running = selectRunningWorkout(state);
  const cards = Object.values(state.workoutExercises)
    .filter(isCardOfOwn(exerciseId))
    .filter(({ workoutId }) => workoutId === running?.id);
  if (cards.length === 0) return null;
  const ids = new Set(cards.map(({ id }) => id));
  return doneCount(
    Object.values(state.workoutSets).filter(({ workoutExerciseId }) => ids.has(workoutExerciseId)),
  );
};
