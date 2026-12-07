import { SET_STATUS, WORKOUT_EXERCISE_STATUS, type WorkoutExercise } from '@tally/shared/model';

import type { SetsByCard } from './feed-order';

// Where the active row goes after "✓" (requirements "Что делает «✓»"): the next pending row of
// the card, else the first pending row of a later card in the feed; only forward, rows above
// are reached by a tap.

export type RowRef = { readonly cardId: string; readonly setId: string };

export const nextActiveRow = (
  feed: readonly WorkoutExercise[],
  setsByCard: SetsByCard,
  current: RowRef,
): RowRef | null => {
  const at = feed.findIndex((card) => card.id === current.cardId);
  const setNo = setsByCard[current.cardId]?.find((set) => set.id === current.setId)?.setNo ?? 0;
  for (const [index, card] of feed.entries()) {
    if (index < at) continue;
    const next = (setsByCard[card.id] ?? []).find(
      (set) => set.status === SET_STATUS.Pending && (index > at || set.setNo > setNo),
    );
    if (next !== undefined) return { cardId: card.id, setId: next.id };
  }
  return null;
};

/** The first pending row of a live card in feed order (where work resumes). */
export const firstPendingRow = (
  feed: readonly WorkoutExercise[],
  setsByCard: SetsByCard,
): RowRef | null => {
  for (const card of feed) {
    if (card.status === WORKOUT_EXERCISE_STATUS.Skipped) continue;
    const pending = setsByCard[card.id]?.find((set) => set.status === SET_STATUS.Pending);
    if (pending !== undefined) return { cardId: card.id, setId: pending.id };
  }
  return null;
};
