import type { AppState } from './app-state';

// Selectors return slices of the state or primitives, so the result is referentially stable
// while its inputs are unchanged (store writes share unchanged objects).

export const selectSettings = (state: AppState) => state.settings;
/** The user's own exercises by id. */
export const selectOwnExercises = (state: AppState) => state.exercises;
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
