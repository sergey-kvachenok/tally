import type { AppState } from './app-state';

// Selectors return slices of the state or primitives, so the result is referentially stable
// while its inputs are unchanged (store writes share unchanged objects). Entity selectors are
// built once per id (useMemo / module scope) so a component subscribes to its own row only.

export const selectWorkout = (state: AppState) => state.workout;
export const selectCardIds = (state: AppState) => state.cardIds;
export const selectSettings = (state: AppState) => state.settings;
export const selectDraft = (state: AppState) => state.draft;
export const selectSync = (state: AppState) => state.sync;

/** One card row. */
export const selectCard = (cardId: string) => (state: AppState) => state.cardsById[cardId];
/** One set row. */
export const selectSet = (setId: string) => (state: AppState) => state.setsById[setId];
/** The set ids of one card, by number. */
export const selectSetIdsOf = (cardId: string) => (state: AppState) => state.setIdsByCard[cardId];
/** What the feed knows of one exercise. */
export const selectExerciseInfoOf = (exerciseId: string) => (state: AppState) =>
  state.exerciseInfo[exerciseId];

/** Offline indicator: no network, or normal commands still waiting. Telemetry never counts. */
export const selectIsOfflineIndicatorOn = (state: AppState): boolean =>
  !state.sync.online || state.sync.pendingNormal > 0;

/** True when the indicator is on because the network is down (not just pending sends). */
export const selectIsOffline = (state: AppState): boolean => !state.sync.online;
