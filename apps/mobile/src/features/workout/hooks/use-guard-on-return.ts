import { useFocusEffect } from 'expo-router';
import { useCallback, useRef } from 'react';

import type { useOneAtATime } from '@/components/ui';

/**
 * The form over the workout goes away under the finger: of a second fast tap on its button, the gestures
 * of the workout that go through `oneAtATime` run none, such as «Готово» of the exercise just created. The
 * others, such as «+ Упражнение» and the steps of a number, still take it.
 */
export const useGuardOnReturn = (oneAtATime: ReturnType<typeof useOneAtATime>): void => {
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
