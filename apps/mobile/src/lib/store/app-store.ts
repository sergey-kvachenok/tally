import type { StoreApi } from 'zustand/vanilla';

import { type AppState, INITIAL_APP_STATE } from './app-state';

// The app store: a zustand-compatible store (useStore subscribes to it) with one addition,
// `batch`: inside it, writes update the state at once (getState sees them) but listeners hear
// one notification at the end — one gesture, one store notification (state-model.md).

export type AppStore = StoreApi<AppState> & {
  /** Runs `fn`; listeners are notified once afterwards if anything changed. */
  readonly batch: <T>(fn: () => T) => T;
  /** Tests only: subscriptions alive now. */
  readonly listenerCount: () => number;
};

type Listener = (state: AppState, previous: AppState) => void;

/** A fresh store (tests make their own; the app uses `appStore`). */
export const createAppStore = (initial: AppState = INITIAL_APP_STATE): AppStore => {
  let state = initial;
  let depth = 0;
  let before: AppState | null = null;
  const listeners = new Set<Listener>();
  const notify = (previous: AppState) => {
    for (const listener of [...listeners]) listener(state, previous);
  };
  const store: AppStore = {
    getState: () => state,
    getInitialState: () => initial,
    setState: (partial, replace) => {
      const patch = typeof partial === 'function' ? partial(state) : partial;
      const next = replace === true ? (patch as AppState) : { ...state, ...patch };
      if (Object.is(next, state)) return;
      const previous = state;
      state = next;
      if (depth === 0) notify(previous);
      else before ??= previous;
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    batch: (fn) => {
      depth += 1;
      try {
        return fn();
      } finally {
        depth -= 1;
        if (depth === 0 && before !== null) {
          const previous = before;
          before = null;
          notify(previous);
        }
      }
    },
    listenerCount: () => listeners.size,
  };
  return store;
};

/** The app's one store. */
export const appStore: AppStore = createAppStore();
