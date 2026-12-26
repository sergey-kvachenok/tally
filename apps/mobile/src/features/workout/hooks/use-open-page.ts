import { useAppStore } from '@/lib/store/use-app-store';

import { selectOpenSetId } from '../lib/read-workout';
import { useIsSpread, useOpenedSetId } from './workout-ui-store';

type OpenPage = {
  /** The set on top; null: every set of the card is done, and none of them was opened. */
  readonly setId: string | null;
  /** Its sets are shown one under another; without a set on top there is nothing to stack them under. */
  readonly isSpread: boolean;
};

/** How a card is open (requirements 5.2). */
export const useOpenPage = (workoutId: string, cardId: string | null): OpenPage => {
  const openedSetId = useOpenedSetId(cardId);
  const setId = useAppStore((state) => selectOpenSetId(state, workoutId, cardId, openedSetId));
  const isSpread = useIsSpread(cardId);
  return { setId, isSpread: isSpread || setId === null };
};
