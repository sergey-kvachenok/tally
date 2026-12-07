import type { WorkoutSet } from '@tally/shared/model';

import type { AppState } from './app-state';

// Selectors return slices of the state or primitives, so the result is referentially stable
// while its inputs are unchanged (project-model.ts shares unchanged objects).

const NO_SETS: readonly WorkoutSet[] = [];

export const selectWorkout = (state: AppState) => state.workout;
export const selectExercises = (state: AppState) => state.exercises;
export const selectSettings = (state: AppState) => state.settings;
export const selectDraft = (state: AppState) => state.draft;
export const selectSync = (state: AppState) => state.sync;

/** A selector for one card's sets; build it once per card (useMemo / module scope). */
export const selectSetsOf =
  (cardId: string) =>
  (state: AppState): readonly WorkoutSet[] =>
    state.setsByCard[cardId] ?? NO_SETS;

/** Offline indicator: no network, or normal commands still waiting. Telemetry never counts. */
export const selectIsOfflineIndicatorOn = (state: AppState): boolean =>
  !state.sync.online || state.sync.pendingNormal > 0;

/** True when the indicator is on because the network is down (not just pending sends). */
export const selectIsOffline = (state: AppState): boolean => !state.sync.online;

export const selectNotes = (state: AppState) => state.notes;
export const selectExerciseInfo = (state: AppState) => state.exerciseInfo;
export const selectSetsByCard = (state: AppState) => state.setsByCard;
