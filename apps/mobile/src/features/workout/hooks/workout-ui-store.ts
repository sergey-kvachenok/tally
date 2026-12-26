import type { Turn } from '@tally/shared/workout';
import { create } from 'zustand';

// What the user looks at in the workout. Not stored: after a start the turn decides it (requirements 5.2).

type WorkoutUi = {
  /** The card the user opened or did something in, or the one the last «Готово» led to; null: none yet. */
  readonly openedId: string | null;
  /** The set each card was opened at, or left at, by the id of the card; null: none any more. */
  readonly setIds: Readonly<Record<string, string | null>>;
  /** Whether the stack of a card is spread out, by the id of the card. */
  readonly spread: Readonly<Record<string, boolean>>;
  /** Whether «Шаг веса» shows its choices in a card, by the id of the card. */
  readonly stepOpen: Readonly<Record<string, boolean>>;
};

const AT_START: WorkoutUi = { openedId: null, setIds: {}, spread: {}, stepOpen: {} };

const useWorkoutUi = create<WorkoutUi>()(() => AT_START);

export const useOpenedId = (): string | null => useWorkoutUi(({ openedId }) => openedId);

export const useOpenedSetId = (cardId: string | null): string | null =>
  useWorkoutUi(({ setIds }) => (cardId === null ? null : (setIds[cardId] ?? null)));

export const useIsSpread = (cardId: string | null): boolean =>
  useWorkoutUi(({ spread }) => cardId !== null && spread[cardId] === true);

export const useIsStepOpen = (cardId: string): boolean =>
  useWorkoutUi(({ stepOpen }) => stepOpen[cardId] === true);

export const readWorkoutUi = (): WorkoutUi => useWorkoutUi.getState();

/** Opens a card; the one that was open is `left` at its set, and opens there again. */
export const openCard = (id: string, left: Turn | null = null): void => {
  useWorkoutUi.setState(({ setIds }) => ({
    openedId: id,
    ...(left !== null && { setIds: { ...setIds, [left.cardId]: left.setId } }),
  }));
};

/** The open card stays open wherever the turn goes. */
export const keepOpen = (cardId: string): void => {
  useWorkoutUi.setState({ openedId: cardId });
};

/**
 * A card opens at the set from now on; how its stack is stays. Null: at the one its turn is at, and at none
 * with every set done.
 */
export const openSet = ({
  cardId,
  setId,
}: Pick<Turn, 'cardId'> & { setId: string | null }): void => {
  useWorkoutUi.setState(({ setIds }) => ({ setIds: { ...setIds, [cardId]: setId } }));
};

export const spreadCard = (cardId: string, isSpread: boolean): void => {
  useWorkoutUi.setState(({ spread }) => ({ spread: { ...spread, [cardId]: isSpread } }));
};

/**
 * After «Готово» in a card: its stack is one again, it stands no more at the set just done, and `next` is
 * open; null: every set is done.
 */
export const passTurn = (cardId: string, next: Turn | null): void => {
  spreadCard(cardId, false);
  useWorkoutUi.setState(({ setIds }) => ({
    setIds: { ...setIds, [cardId]: null, ...(next !== null && { [next.cardId]: next.setId }) },
    ...(next !== null && { openedId: next.cardId }),
  }));
};

export const showStepChoices = (cardId: string, isOpen: boolean): void => {
  useWorkoutUi.setState(({ stepOpen }) => ({ stepOpen: { ...stepOpen, [cardId]: isOpen } }));
};

/** The workout is over, or a test begins: nothing of it is remembered, as after a start of the app. */
export const forgetWorkoutUi = (): void => {
  useWorkoutUi.setState(AT_START);
};
