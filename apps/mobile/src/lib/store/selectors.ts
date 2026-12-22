import type { AppState } from './app-state';

// Selectors return slices of the state or primitives, so the result is referentially stable
// while its inputs are unchanged (store writes share unchanged objects).

export const selectSettings = (state: AppState) => state.settings;
/**
 * The waiting changes that could not be sent, 0 while a sending has not failed; a refused one is
 * not among them (decisions/offline.md, "Queue").
 */
export const selectUnsent = ({ sync }: AppState) => (sync.isStalled ? sync.pending : 0);
export const selectLocale = (state: AppState) => state.settings?.locale;
