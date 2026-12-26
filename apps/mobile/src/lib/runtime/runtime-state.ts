import type { DatabaseRefusal } from '../db/database-refused';

// What the root layout knows about the runtime: still starting, ready, or failed, at the start or while
// it ran, with the reason the user sees instead of the app.

export const RUNTIME_STATUS = { Starting: 'starting', Ready: 'ready', Failed: 'failed' } as const;

export type RuntimeState =
  | { readonly status: typeof RUNTIME_STATUS.Starting }
  | { readonly status: typeof RUNTIME_STATUS.Ready }
  | {
      readonly status: typeof RUNTIME_STATUS.Failed;
      /** Why the database is not used, when that is what failed: it has a screen of its own. */
      readonly refusal: DatabaseRefusal | null;
      readonly detail: string;
    };

/** The runtime's state and a retry that starts it again after a failure. */
export type AppRuntime = { readonly state: RuntimeState; readonly retry: () => void };

export const RUNTIME_STARTING: RuntimeState = { status: RUNTIME_STATUS.Starting };
export const RUNTIME_READY: RuntimeState = { status: RUNTIME_STATUS.Ready };
