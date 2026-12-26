import { picked } from '../exercise/exercise-parts';
import {
  isWeightAdded,
  mayRecord,
  type Recording,
  SET_FIELDS,
  setFieldsOf,
} from '../exercise/exercise-type';
import { distanceIn, weightIn } from '../exercise/set-editor';
import type { SetNumbers, SetValues } from '../model/exercise';
import type { CardSettings, WorkoutSet } from '../model/workout';

// The sets of a card (requirements 5.2). The numbers of a set are in the units of its card.

/** The numbers of a set, and nothing else it holds. */
export const setNumbersOf = (set: SetNumbers): SetNumbers =>
  // SET_FIELDS names every field of SetNumbers.
  picked<SetNumbers>(set, SET_FIELDS) as SetNumbers;

/** The numbers with the units the card says they are in. */
export const withUnits = (
  { weightUnit, distanceUnit }: Pick<CardSettings, 'weightUnit' | 'distanceUnit'>,
  { weight, distance, reps, timeSec }: SetNumbers,
): SetValues => ({
  ...weightIn(weight, weightUnit),
  ...distanceIn(distance, distanceUnit),
  reps,
  timeSec,
});

/** Whether a set of the card may hold the numbers. */
export const mayHold = (card: CardSettings, numbers: SetNumbers): boolean =>
  SET_FIELDS.every((field) => mayRecord(card, withUnits(card, numbers), field));

/** The numbers a set is done with: an added weight left empty is «without weight», which is 0. */
const numbersDone = (card: Recording, numbers: SetNumbers): SetNumbers => ({
  ...setNumbersOf(numbers),
  weight: numbers.weight ?? (isWeightAdded(card) ? 0 : null),
});

/** Whether a set with the numbers can be done: every number the exercise records is there. */
export const canBeDone = (card: Recording, numbers: SetNumbers): boolean => {
  const done = numbersDone(card, numbers);
  return setFieldsOf(card).every((field) => done[field] !== null);
};

/**
 * The numbers of a set after some of them changed. A done set never gets an empty one: null when it would,
 * and an added weight that is emptied is recorded as at «Готово».
 */
export const editedNumbers = (
  card: Recording,
  set: SetNumbers & Pick<WorkoutSet, 'doneAt'>,
  changed: Partial<SetNumbers>,
): SetNumbers | null => {
  const numbers = { ...setNumbersOf(set), ...changed };
  if (!isDone(set)) return numbers;
  return canBeDone(card, numbers) ? numbersDone(card, numbers) : null;
};

export const isDone = ({ doneAt }: Pick<WorkoutSet, 'doneAt'>): boolean => doneAt !== null;

export const doneCount = (sets: readonly Pick<WorkoutSet, 'doneAt'>[]): number =>
  sets.filter(isDone).length;

/** Whether a workout with the sets of all its cards can be finished; until then it can be cancelled. */
export const hasDoneSet = (sets: readonly Pick<WorkoutSet, 'doneAt'>[]): boolean =>
  sets.some(isDone);

/** Whether every set of a card is done; a card without sets is not. */
export const isCardDone = (sets: readonly Pick<WorkoutSet, 'doneAt'>[]): boolean =>
  sets.length > 0 && sets.every(isDone);

/**
 * The sets that change when `set` of the card is done (requirements 5.2): that one, and the later ones that
 * are not done and have nothing where it has a number. An added weight nobody entered passes on to none.
 * `sets` are those of the card in order.
 */
export const setsOnDone = (
  card: Recording,
  sets: readonly WorkoutSet[],
  set: WorkoutSet,
  doneAt: string,
): readonly WorkoutSet[] => {
  const entered = SET_FIELDS.filter((field) => set[field] !== null);
  const later = sets.slice(sets.findIndex(({ id }) => id === set.id) + 1);
  return [
    { ...set, ...numbersDone(card, set), doneAt },
    ...later.flatMap((one) => {
      const passed = isDone(one) ? [] : entered.filter((field) => one[field] === null);
      return passed.length === 0 ? [] : [{ ...one, ...picked<SetNumbers>(set, passed) }];
    }),
  ];
};
