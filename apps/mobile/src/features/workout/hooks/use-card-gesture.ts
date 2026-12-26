import { useCallback } from 'react';

import { useGesture } from '@/lib/store/use-gesture';

import { keepOpen } from './workout-ui-store';

/**
 * One command of a tap in an open card. The card stays the open one: after a start of the app it is open
 * only because the turn is in it, and the command may move the turn to another.
 */
export const useCardGesture = (cardId: string): ReturnType<typeof useGesture> => {
  const gesture = useGesture();
  return useCallback(
    (input, options) => {
      keepOpen(cardId);
      return gesture(input, options);
    },
    [cardId, gesture],
  );
};
