import { AppState } from 'react-native';

const ACTIVE = 'active';

/** Whether the app is in the foreground now. */
export const isAppActive = (): boolean => AppState.currentState === ACTIVE;

type ActivityListener = {
  /** The app returned to the foreground. */
  readonly onForeground: () => void;
  /** The app left the foreground. */
  readonly onBackground: () => void;
};

/** Tells of every change between the foreground and anything else; returns the unsubscribe. */
export const watchActivity = ({ onForeground, onBackground }: ActivityListener): (() => void) => {
  let wasActive = isAppActive();
  const subscription = AppState.addEventListener('change', (next) => {
    const isActive = next === ACTIVE;
    if (isActive === wasActive) return;
    wasActive = isActive;
    if (isActive) onForeground();
    else onBackground();
  });
  return () => {
    subscription.remove();
  };
};
