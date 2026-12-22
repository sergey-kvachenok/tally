import type { RefusalActions } from './refusal-actions';

// The app-wide actions on a refused change, registered once the runtime runs. Before it, and in the
// web preview, which has none, a tap does nothing.

let registered: RefusalActions | null = null;

export const registerRefusalActions = (actions: RefusalActions | null): void => {
  registered = actions;
};

/** «Повторить»; stable function identity for the plaque. */
export const retryRefusedChanges = (): void => {
  registered?.retry();
};

/** «Убрать»; stable function identity for the plaque. */
export const discardRefusedChanges = (): void => {
  void registered?.discard();
};
