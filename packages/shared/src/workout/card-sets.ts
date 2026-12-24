import { picked } from '../exercise/exercise-parts';
import { mayRecord, type Recording, SET_FIELDS, setFieldsOf } from '../exercise/exercise-type';
import { distanceIn, weightIn } from '../exercise/set-editor';
import type { SetNumbers, SetValues } from '../model/exercise';
import type { CardSettings, WorkoutSet } from '../model/workout';

// The sets of a card (requirements 5.2). The numbers of a set are in the units of its card.

type AnySet = SetNumbers & Pick<WorkoutSet, 'id' | 'doneAt'>;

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

/** Whether every number the exercise records is there, so that the set can be done. */
export const isFilled = (card: Recording, numbers: SetNumbers): boolean =>
  setFieldsOf(card).every((field) => numbers[field] !== null);

export const isDone = ({ doneAt }: Pick<WorkoutSet, 'doneAt'>): boolean => doneAt !== null;

/** Whether every set of a card is done; a card without sets is not. */
export const isCardDone = (sets: readonly Pick<WorkoutSet, 'doneAt'>[]): boolean =>
  sets.length > 0 && sets.every(isDone);

/**
 * The sets that change when the set `id` gets `numbers`: that one, and the later ones that are not done
 * and have nothing where it now has a number (requirements 5.2). `sets` are in order.
 */
export const changedSets = <S extends AnySet>(
  sets: readonly S[],
  id: string,
  numbers: Partial<SetNumbers>,
): readonly S[] => {
  const at = sets.findIndex((set) => set.id === id);
  return sets.flatMap((set, place) => {
    if (place === at) return [{ ...set, ...numbers }];
    if (place < at || isDone(set)) return [];
    const passed = SET_FIELDS.filter((field) => set[field] === null && numbers[field] != null);
    if (passed.length === 0) return [];
    return [{ ...set, ...Object.fromEntries(passed.map((field) => [field, numbers[field]])) }];
  });
};
