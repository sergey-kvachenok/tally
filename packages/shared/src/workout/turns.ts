import type { WorkoutSet } from '../model/workout';
import { isCardDone, isDone } from './card-sets';

// Whose turn it is in a workout (requirements 5.2). The cards and their sets are in their order.

type TurnSet = Pick<WorkoutSet, 'id' | 'doneAt'>;
export type TurnCard = { readonly id: string; readonly sets: readonly TurnSet[] };
export type Turn = { readonly cardId: string; readonly setId: string };

type Step = Turn & { readonly doneAt: string | null };

/** Every set in the order it is done: card by card. A superset is done round by round, and says it here. */
const steps = (cards: readonly TurnCard[]): readonly Step[] =>
  cards.flatMap(({ id: cardId, sets }) =>
    sets.map(({ id: setId, doneAt }) => ({ cardId, setId, doneAt })),
  );

const firstOpen = (list: readonly Step[]): Turn | null => {
  const step = list.find((one) => !isDone(one));
  return step === undefined ? null : { cardId: step.cardId, setId: step.setId };
};

/** The set to do after `setId`: the next one that is not done, and after the last one the earlier ones. */
export const nextTurn = (cards: readonly TurnCard[], setId: string): Turn | null => {
  const all = steps(cards);
  const after = all.findIndex((step) => step.setId === setId) + 1;
  return firstOpen(all.slice(after)) ?? firstOpen(all.slice(0, after));
};

const doneLast = (cards: readonly TurnCard[]): Turn | null =>
  steps(cards).reduce<Step | null>(
    (latest, step) =>
      step.doneAt !== null && step.doneAt >= (latest?.doneAt ?? '') ? step : latest,
    null,
  );

/** Whose turn it is in a workout just opened: after the set done last, and in a new one the first. */
export const turnNow = (cards: readonly TurnCard[]): Turn | null => {
  const last = doneLast(cards);
  return last === null ? firstOpen(steps(cards)) : nextTurn(cards, last.setId);
};

/** The card such a workout opens at: the one whose turn it is, and with every set done the one done last. */
export const openingCard = (cards: readonly TurnCard[]): string | null =>
  (turnNow(cards) ?? doneLast(cards))?.cardId ?? null;

/** The set a card opens at: the first that is not done; null: all of them are. */
export const openingSet = (sets: readonly TurnSet[]): string | null =>
  sets.find((set) => !isDone(set))?.id ?? null;

/** Another exercise that is begun and not finished, to be reminded of before the open one is done. */
export const begunCard = (cards: readonly TurnCard[], openCardId: string): string | null =>
  cards.find(({ id, sets }) => id !== openCardId && sets.some(isDone) && !isCardDone(sets))?.id ??
  null;
