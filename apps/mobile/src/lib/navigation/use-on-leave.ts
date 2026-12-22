import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef } from 'react';

import { watchActivity } from '../runtime/watch-activity';

/**
 * Calls `onLeave` whenever the user may not come back to what is on screen: the app leaves the
 * foreground (Android may then end it), the screen loses its focus, the component goes away. It
 * can be called with nothing in progress, and twice in a row.
 */
export const useOnLeave = (onLeave: () => void): void => {
  const latest = useRef(onLeave);
  useEffect(() => {
    latest.current = onLeave;
  });
  useFocusEffect(
    useCallback(() => {
      const leave = () => {
        latest.current();
      };
      const stopWatching = watchActivity({ onForeground: () => undefined, onBackground: leave });
      return () => {
        stopWatching();
        leave();
      };
    }, []),
  );
};
