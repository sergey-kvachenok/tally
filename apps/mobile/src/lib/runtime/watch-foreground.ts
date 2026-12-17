import { AppState } from 'react-native';

const ACTIVE = 'active';

/** Calls back each time the app returns to the foreground; returns the unsubscribe. */
export const watchForeground = (onForeground: () => void): (() => void) => {
  let previous = AppState.currentState;
  const subscription = AppState.addEventListener('change', (next) => {
    if (next === ACTIVE && previous !== ACTIVE) onForeground();
    previous = next;
  });
  return () => {
    subscription.remove();
  };
};
