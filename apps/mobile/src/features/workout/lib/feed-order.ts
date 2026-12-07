import {
  SET_STATUS,
  SET_TYPE,
  WORKOUT_EXERCISE_STATUS,
  type WorkoutExercise,
  type WorkoutSet,
} from '@tally/shared/model';

// Order of the feed (requirements "Лента", "Пропуск"): cards by position, skipped ones grey at
// the end. Sorting is the screen's; the stored order is the card positions.

export type SetsByCard = Readonly<Record<string, readonly WorkoutSet[]>>;

const isSkipped = (card: WorkoutExercise): boolean =>
  card.status === WORKOUT_EXERCISE_STATUS.Skipped;

/** Cards in feed order: the live ones by position, then the skipped ones. */
export const feedOrder = (cards: readonly WorkoutExercise[]): readonly WorkoutExercise[] => [
  ...cards.filter((card) => !isSkipped(card)),
  ...cards.filter(isSkipped),
];

/** A done set that counts as work (warm-ups never move a card or end an exercise). */
export const isDoneWork = (set: WorkoutSet): boolean =>
  set.status === SET_STATUS.Done && set.setType !== SET_TYPE.Warmup;

export const hasDoneWork = (sets: readonly WorkoutSet[] | undefined): boolean =>
  (sets ?? []).some(isDoneWork);

export const pendingSetsOf = (sets: readonly WorkoutSet[] | undefined): readonly WorkoutSet[] =>
  (sets ?? []).filter((set) => set.status === SET_STATUS.Pending);
