import { useCallback } from 'react';

import { readAppState } from '@/lib/store/use-app-store';
import { useGesture } from '@/lib/store/use-gesture';

import { selectCard, selectOpenCardId } from '../lib/read-workout';
import { keepOpen, readWorkoutUi } from './workout-ui-store';

/** The card that is open in the workout of this one; null: there is no such workout any more. */
const openCardBeside = (cardId: string): string | null =>
  readAppState((state) => {
    const card = selectCard(state, cardId);
    return card === undefined
      ? null
      : selectOpenCardId(state, card.workoutId, readWorkoutUi().openedId);
  });

/**
 * One command of a gesture in a card. The open card stays open: after a start of the app it is open only
 * because the turn is in it, and the command may move the turn to another. It is not always this card: a
 * button still held here gives its number once another card was opened.
 */
export const useCardGesture = (cardId: string): ReturnType<typeof useGesture> => {
  const gesture = useGesture();
  return useCallback(
    (input, options) => {
      const openId = openCardBeside(cardId);
      if (openId !== null) keepOpen(openId);
      return gesture(input, options);
    },
    [cardId, gesture],
  );
};
