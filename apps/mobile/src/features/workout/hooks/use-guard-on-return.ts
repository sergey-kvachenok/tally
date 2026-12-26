import { useFocusEffect } from 'expo-router';
import { useCallback, useRef } from 'react';

import type { useOneAtATime } from '@/components/ui';

/**
 * The form over the workout goes away under the finger: a second fast tap on its button is not for what
 * the workout has in that place, such as «Готово» of the exercise just created.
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
