import type { AppState } from './app-state';

// Selectors return slices of the state or primitives, so the result is referentially stable
// while its inputs are unchanged (store writes share unchanged objects).

export const selectSettings = (state: AppState) => state.settings;
export const selectSync = (state: AppState) => state.sync;

/** Offline indicator: no network, or normal commands still waiting. Telemetry never counts. */
export const selectIsOfflineIndicatorOn = (state: AppState): boolean =>
  !state.sync.online || state.sync.pendingNormal > 0;

/** True when the indicator is on because the network is down (not just pending sends). */
export const selectIsOffline = (state: AppState): boolean => !state.sync.online;
