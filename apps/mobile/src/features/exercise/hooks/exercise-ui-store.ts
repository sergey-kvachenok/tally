import { create } from 'zustand';

// What the form of an exercise is told by a gesture made outside it. Not stored.

/** How often the «Отменить» of a reset brought the edits of each catalog exercise back, by its slug. */
const useRestored = create<Readonly<Record<string, number>>>()(() => ({}));

/** The edits are back: a form of the exercise that was opened after the reset opens again. */
export const noteEditsRestored = (slug: string): void => {
  useRestored.setState((times) => ({ [slug]: (times[slug] ?? 0) + 1 }));
};

/** Another number after each time the edits of the exercise came back. */
export const useTimesRestored = (id: string): number => useRestored((times) => times[id] ?? 0);
