import { readAppState } from '@/lib/store/use-app-store';

import { selectOpenCardId, selectOpenSetId } from '../lib/read-workout';
import { openCard, readWorkoutUi } from './workout-ui-store';

/** Opens a card of the workout; the one that is left keeps the set it stands at (requirements 5.2). */
export const openOtherCard = (workoutId: string, id: string): void => {
  const { openedId, setIds } = readWorkoutUi();
  const left = readAppState((state) => {
    const cardId = selectOpenCardId(state, workoutId, openedId);
    if (cardId === null) return null;
    const setId = selectOpenSetId(state, workoutId, cardId, setIds[cardId] ?? null);
    return setId === null ? null : { cardId, setId };
  });
  openCard(id, left);
};
