import type { Turn } from '@tally/shared/workout';
import { create } from 'zustand';

// What the user looks at in the workout. Not stored: after a start the turn decides it (requirements 5.2).

type WorkoutUi = {
  /** The card the user opened, or the one the last «Готово» led to; null: none yet. */
  readonly openedId: string | null;
  /** The set each card was opened at, or left at, by the id of the card. */
  readonly setIds: Readonly<Record<string, string>>;
  /** Whether the stack of a card is spread out, by the id of the card. */
  readonly spread: Readonly<Record<string, boolean>>;
};

const AT_START: WorkoutUi = { openedId: null, setIds: {}, spread: {} };

const useWorkoutUi = create<WorkoutUi>()(() => AT_START);

export const useOpenedId = (): string | null => useWorkoutUi(({ openedId }) => openedId);

export const useOpenedSetId = (cardId: string | null): string | null =>
  useWorkoutUi(({ setIds }) => (cardId === null ? null : (setIds[cardId] ?? null)));

export const useIsSpread = (cardId: string | null): boolean =>
  useWorkoutUi(({ spread }) => cardId !== null && spread[cardId] === true);

export const readWorkoutUi = (): WorkoutUi => useWorkoutUi.getState();

/** Opens a card; the one that was open is `left` at its set, and opens there again. */
export const openCard = (id: string, left: Turn | null = null): void => {
  useWorkoutUi.setState(({ setIds }) => ({
    openedId: id,
    ...(left !== null && { setIds: { ...setIds, [left.cardId]: left.setId } }),
  }));
};

/** The set becomes the top page of its card, and the stack is one again. */
export const openSet = ({ cardId, setId }: Turn): void => {
  useWorkoutUi.setState(({ setIds, spread }) => ({
    setIds: { ...setIds, [cardId]: setId },
    spread: { ...spread, [cardId]: false },
  }));
};

export const spreadCard = (cardId: string, isSpread: boolean): void => {
  useWorkoutUi.setState(({ spread }) => ({ spread: { ...spread, [cardId]: isSpread } }));
};

/** After «Готово» in a card: its stack is one again, and `next` is open; null: every set is done. */
export const passTurn = (cardId: string, next: Turn | null): void => {
  spreadCard(cardId, false);
  if (next === null) return;
  useWorkoutUi.setState(({ setIds }) => ({
    openedId: next.cardId,
    setIds: { ...setIds, [next.cardId]: next.setId },
  }));
};

/** Tests only: what is left of it by a start of the app. */
export const forgetWorkoutUi = (): void => {
  useWorkoutUi.setState(AT_START);
};
