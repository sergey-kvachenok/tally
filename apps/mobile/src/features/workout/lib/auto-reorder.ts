import type { WorkoutExercise } from '@tally/shared/model';

import { hasDoneWork, type SetsByCard } from './feed-order';

// The move on a card's first "✓" (requirements "Skip and replace"): the card rises to stand
// right after the last card with done sets; the cards it passes keep their order. Only up,
// only on the first work set; a warm-up is not a first "✓".

/** The new card order (ids), or null when the card stays where it is. */
export const orderAfterFirstCheck = (
  cards: readonly WorkoutExercise[],
  setsByCard: SetsByCard,
  cardId: string,
): readonly string[] | null => {
  const from = cards.findIndex((card) => card.id === cardId);
  if (from < 0 || hasDoneWork(setsByCard[cardId])) return null;
  const others = cards.filter((card) => card.id !== cardId);
  const lastDone = others.findLastIndex((card) => hasDoneWork(setsByCard[card.id]));
  const to = lastDone + 1;
  if (to >= from) return null;
  const ids = others.map((card) => card.id);
  return [...ids.slice(0, to), cardId, ...ids.slice(to)];
};
