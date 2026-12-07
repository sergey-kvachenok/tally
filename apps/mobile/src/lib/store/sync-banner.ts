import type { AppState } from './app-state';

// What the sync banner shows, most urgent first: a lost session (nothing reaches the
// server), commands a rule refused (they need the user), a queue that keeps failing (it
// retries by itself). Primitives only, so the banner re-renders only when one changes.

export const SYNC_BANNER = {
  SignedOut: 'signed_out',
  NotSaved: 'not_saved',
  Retrying: 'retrying',
} as const;
export type SyncBanner = (typeof SYNC_BANNER)[keyof typeof SYNC_BANNER];

export const selectSyncBanner = ({ sync }: AppState): SyncBanner | null => {
  if (sync.signedOut) return SYNC_BANNER.SignedOut;
  if (sync.quarantined > 0) return SYNC_BANNER.NotSaved;
  return sync.retrying ? SYNC_BANNER.Retrying : null;
};

/** Commands waiting for "Retry" or "Discard". */
export const selectQuarantined = (state: AppState): number => state.sync.quarantined;
