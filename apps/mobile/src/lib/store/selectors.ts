import type { AppState } from './app-state';

// Selectors return slices of the state or primitives, so the result is referentially stable
// while its inputs are unchanged (store writes share unchanged objects).

export const selectSettings = (state: AppState) => state.settings;
/** The waiting changes; a refused one is not among them (decisions/offline.md, "Queue"). */
export const selectUnsent = (state: AppState) => state.sync.pending;
export const selectLocale = (state: AppState) => state.settings?.locale;
