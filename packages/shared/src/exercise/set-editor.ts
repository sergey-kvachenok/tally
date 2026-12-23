import type { WeightUnit } from '../model/constants';
import type { PlannedSet, SetValues } from '../model/exercise';
import { convertWeight } from './convert-weight';

// The set editor's rules (requirements 4.6 «По умолчанию»): what a gesture makes of the list of
// planned sets. A list is never empty, and nothing here changes the one it is given.

type SetList<S extends PlannedSet> = readonly S[];

export const EMPTY_SET_VALUES: SetValues = {
  weight: null,
  weightUnit: null,
  reps: null,
  timeSec: null,
};

/** The first set of a new exercise: nothing entered. */
export const newSet = (id: string): PlannedSet => ({
  id,
  ...EMPTY_SET_VALUES,
  isCustomized: false,
});

/** A weight with its unit, as a set holds them; an empty weight has none. */
export const weightIn = (
  weight: number | null,
  unit: WeightUnit,
): Pick<SetValues, 'weight' | 'weightUnit'> => ({
  weight,
  weightUnit: weight === null ? null : unit,
});

/**
 * The set at `index` gets `values`, and so do the later ones the user did not change by themselves.
 * A change of any set but the first makes it one of those.
 */
export const editSet = <S extends PlannedSet>(
  sets: SetList<S>,
  index: number,
  values: Partial<SetValues>,
): SetList<S> =>
  sets.map((set, at) => {
    if (at === index) return { ...set, ...values, isCustomized: set.isCustomized || index > 0 };
    return at > index && !set.isCustomized ? { ...set, ...values } : set;
  });

/** One more set with the numbers of the last. */
export const addSet = <S extends PlannedSet>(sets: SetList<S>, id: string): SetList<S> =>
  sets.flatMap((set, at) =>
    at === sets.length - 1 ? [set, { ...set, id, isCustomized: false }] : [set],
  );

/** The list without the set at `index`; the only set stays. */
export const removeSet = <S extends PlannedSet>(sets: SetList<S>, index: number): SetList<S> =>
  sets.length === 1 ? sets : sets.filter((_set, at) => at !== index);

/** The first `count` sets with nothing entered. */
export const emptiedSets = <S extends PlannedSet>(sets: SetList<S>, count: number): SetList<S> =>
  sets.slice(0, count).map((set) => ({ ...set, ...EMPTY_SET_VALUES, isCustomized: false }));

/** The sets with every weight read in `unit`, rounded to `step` when it was in the other one. */
export const setsInUnit = <S extends PlannedSet>(
  sets: SetList<S>,
  unit: WeightUnit,
  step: number,
): SetList<S> =>
  sets.map((set) =>
    set.weight === null || set.weightUnit === null
      ? set
      : { ...set, ...weightIn(convertWeight(set.weight, set.weightUnit, unit, step), unit) },
  );
