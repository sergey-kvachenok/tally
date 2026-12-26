import type { WorkoutSet } from '../model/workout';
import { isCardDone, isDone } from './card-sets';

// Whose turn it is in a workout (requirements 5.2). The cards and their sets are in their order.

type TurnSet = Pick<WorkoutSet, 'id' | 'doneAt'>;
export type TurnCard = { readonly id: string; readonly sets: readonly TurnSet[] };
export type Turn = { readonly cardId: string; readonly setId: string };

/** What was done last, and of two things done at one time the later in the list. */
const doneLast = <T extends { readonly doneAt: string | null }>(list: readonly T[]): T | null =>
  list.reduce<T | null>(
    (latest, one) => (one.doneAt !== null && one.doneAt >= (latest?.doneAt ?? '') ? one : latest),
    null,
  );

/**
 * The set a card opens at, which is the one its turn is at too: the next not done after the one done last
 * in the card, and after the last one an earlier one that was passed by; null: all of them are done.
 */
export const openingSet = (sets: readonly TurnSet[]): string | null => {
  const last = doneLast(sets);
  const after = last === null ? 0 : sets.indexOf(last) + 1;
  return [...sets.slice(after), ...sets.slice(0, after)].find((set) => !isDone(set))?.id ?? null;
};

/** The turn after a set of the card was done: in that card, then in those after it, then in those before it. */
export const nextTurn = (cards: readonly TurnCard[], cardId: string): Turn | null => {
  const at = cards.findIndex(({ id }) => id === cardId);
  for (const { id, sets } of [...cards.slice(at), ...cards.slice(0, at)]) {
    const setId = openingSet(sets);
    if (setId !== null) return { cardId: id, setId };
  }
  return null;
};

/** The card a set was done in last; null: no set is done. */
const cardDoneLast = (cards: readonly TurnCard[]): string | null =>
  doneLast(cards.flatMap(({ id, sets }) => sets.map(({ doneAt }) => ({ id, doneAt }))))?.id ?? null;

/** Whose turn it is in a workout just opened: after the set done last, and in a new one the first. */
export const turnNow = (cards: readonly TurnCard[]): Turn | null => {
  const from = cardDoneLast(cards) ?? cards[0]?.id;
  return from === undefined ? null : nextTurn(cards, from);
};

/** The card such a workout opens at: the one whose turn it is, and with every set done the one done last. */
export const openingCard = (cards: readonly TurnCard[]): string | null =>
  turnNow(cards)?.cardId ?? cardDoneLast(cards);

/** Another exercise that is begun and not finished, to be reminded of before the open one is done. */
export const begunCard = (cards: readonly TurnCard[], openCardId: string): string | null =>
  cards.find(({ id, sets }) => id !== openCardId && sets.some(isDone) && !isCardDone(sets))?.id ??
  null;
