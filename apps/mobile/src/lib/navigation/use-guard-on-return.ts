import { useFocusEffect } from 'expo-router';
import { useCallback, useRef } from 'react';

/**
 * What was over this screen goes away under the finger: of a second fast tap on the button that sent it
 * away, the gestures here that go through `oneAtATime` run none, such as «Готово» of the exercise just
 * created, or the tab under «Завершить». The others still take it.
 */
export const useGuardOnReturn = (oneAtATime: (gesture: () => void) => void): void => {
  const wasLeft = useRef(false);
  useFocusEffect(
    useCallback(() => {
      if (wasLeft.current) oneAtATime(() => undefined);
      return () => {
        wasLeft.current = true;
      };
    }, [oneAtATime]),
  );
};
