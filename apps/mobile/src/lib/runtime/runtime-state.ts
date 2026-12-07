// What the root layout knows about the runtime start: still starting, ready, or failed with
// the reason the user sees on the "Could not start" screen.

export const RUNTIME_STATUS = { Starting: 'starting', Ready: 'ready', Failed: 'failed' } as const;

export type RuntimeState =
  | { readonly status: typeof RUNTIME_STATUS.Starting }
  | { readonly status: typeof RUNTIME_STATUS.Ready }
  | { readonly status: typeof RUNTIME_STATUS.Failed; readonly detail: string };

/** The runtime's state and a retry that starts it again after a failure. */
export type AppRuntime = { readonly state: RuntimeState; readonly retry: () => void };

export const RUNTIME_STARTING: RuntimeState = { status: RUNTIME_STATUS.Starting };
export const RUNTIME_READY: RuntimeState = { status: RUNTIME_STATUS.Ready };
