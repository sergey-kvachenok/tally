import type { SyncEngine } from './sync-engine';

// The sync banner's buttons, registered once the engine runs (like the dispatcher). Until
// then, or after it stops, a tap does nothing: the banner only shows what a running engine
// put in the store.

export type SyncActions = Pick<SyncEngine, 'retryUnsaved' | 'discardUnsaved' | 'signInAgain'>;

let registered: SyncActions | null = null;

export const registerSyncActions = (actions: SyncActions | null): void => {
  registered = actions;
};

/** Stable functions for the banner; each forwards to the running engine. */
export const syncActions: SyncActions = {
  retryUnsaved: () => {
    registered?.retryUnsaved();
  },
  discardUnsaved: () => registered?.discardUnsaved() ?? Promise.resolve(),
  signInAgain: () => registered?.signInAgain() ?? Promise.resolve(),
};
