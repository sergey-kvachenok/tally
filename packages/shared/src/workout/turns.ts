import type { WorkoutSet } from '../model/workout';
import { isCardDone, isDone } from './card-sets';

// Whose turn it is in a workout (requirements 5.2). The cards and their sets are in their order.

type TurnSet = Pick<WorkoutSet, 'id' | 'doneAt'>;
export type TurnCard = { readonly id: string; readonly sets: readonly TurnSet[] };
export type Turn = { readonly cardId: string; readonly setId: string };

/** The set done last, and of two done at one time the later in the order; null: none is done. */
const doneLast = (cards: readonly TurnCard[]): Turn | null =>
  cards
    .flatMap(({ id: cardId, sets }) =>
      sets.map(({ id: setId, doneAt }) => ({ cardId, setId, doneAt })),
    )
    .reduce<(Turn & { readonly doneAt: string }) | null>(
      (latest, { doneAt, ...step }) =>
        doneAt !== null && doneAt >= (latest?.doneAt ?? '') ? { ...step, doneAt } : latest,
      null,
    );

/**
 * The set a card opens at, and the one its turn is at. The exercise of the set done last goes on after that
 * set, and after its last one with one that was passed by; any other begins at its first set that is not
 * done. Null: all of them are done.
 */
export const openingSet = (cards: readonly TurnCard[], cardId: string): string | null => {
  const sets = cards.find(({ id }) => id === cardId)?.sets ?? [];
  const last = doneLast(cards)?.setId;
  // The place after it; the first one when it is a set of another exercise.
  const after = sets.findIndex(({ id }) => id === last) + 1;
  return [...sets.slice(after), ...sets.slice(0, after)].find((set) => !isDone(set))?.id ?? null;
};

/** The turn after a set of the card was done: in that card, then in those after it, then in those before it. */
export const nextTurn = (cards: readonly TurnCard[], cardId: string): Turn | null => {
  const at = cards.findIndex(({ id }) => id === cardId);
  for (const { id } of [...cards.slice(at), ...cards.slice(0, at)]) {
    const setId = openingSet(cards, id);
    if (setId !== null) return { cardId: id, setId };
  }
  return null;
};

/** Whose turn it is in a workout just opened: after the set done last, and in a new one the first. */
export const turnNow = (cards: readonly TurnCard[]): Turn | null => {
  const from = doneLast(cards)?.cardId ?? cards[0]?.id;
  return from === undefined ? null : nextTurn(cards, from);
};

/** The card such a workout opens at: the one whose turn it is, and with every set done the one done last. */
export const openingCard = (cards: readonly TurnCard[]): string | null =>
  (turnNow(cards) ?? doneLast(cards))?.cardId ?? null;

/** Another exercise that is begun and not finished, to be reminded of before the open one is done. */
export const begunCard = (cards: readonly TurnCard[], openCardId: string): string | null =>
  cards.find(({ id, sets }) => id !== openCardId && sets.some(isDone) && !isCardDone(sets))?.id ??
  null;
