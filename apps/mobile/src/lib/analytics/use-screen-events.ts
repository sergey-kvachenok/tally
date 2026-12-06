import { useEffect } from 'react';

import { screenTracker } from './screen-tracker';

/** screen_view / screen_leave for the screen on top; the root layout passes the route's name. */
export const useScreenEvents = (screen: string | null): void => {
  useEffect(() => {
    screenTracker.enter(screen);
  }, [screen]);
  useEffect(
    () => () => {
      screenTracker.enter(null);
    },
    [],
  );
};
