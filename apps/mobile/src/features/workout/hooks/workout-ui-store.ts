import { create } from 'zustand';

// Which exercise of the workout the user looks at. Not stored: a start opens the one whose turn it is.

type WorkoutUi = {
  /** The card the user opened, or the one the last «Готово» led to; null: none yet. */
  readonly openedId: string | null;
};

const useWorkoutUi = create<WorkoutUi>()(() => ({ openedId: null }));

export const useOpenedId = (): string | null => useWorkoutUi(({ openedId }) => openedId);

export const openCard = (id: string): void => {
  useWorkoutUi.setState({ openedId: id });
};
