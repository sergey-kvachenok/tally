import type { DistanceUnit, WeightUnit } from '../model/constants';
import type { PlannedSet, SetValues } from '../model/exercise';
import { EXERCISE_SETS_MAX } from '../model/exercise-constants';
import { convertDistance, convertWeight, type Reading } from './convert-measure';

// The set editor's rules (requirements 4.6 «По умолчанию»): what a gesture makes of the list of
// planned sets. A list is never empty, and nothing here changes the one it is given.

type SetList<S extends PlannedSet> = readonly S[];

export const EMPTY_SET_VALUES: SetValues = {
  weight: null,
  weightUnit: null,
  distance: null,
  distanceUnit: null,
  reps: null,
  timeSec: null,
};

/** A set with nothing entered. */
export const newSet = (id: string): PlannedSet => ({
  id,
  ...EMPTY_SET_VALUES,
  isCustomized: false,
});

/** A weight with its unit, as a set holds them; an empty weight has none. */
export const weightIn = (
  weight: number | null,
  unit: WeightUnit | null,
): Pick<SetValues, 'weight' | 'weightUnit'> => ({
  weight,
  weightUnit: weight === null ? null : unit,
});

/** A distance with its unit, as a set holds them; an empty distance has none. */
export const distanceIn = (
  distance: number | null,
  unit: DistanceUnit | null,
): Pick<SetValues, 'distance' | 'distanceUnit'> => ({
  distance,
  distanceUnit: distance === null ? null : unit,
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

/** Whether one more set may join these. */
export const hasRoomForSet = (sets: readonly unknown[]): boolean => sets.length < EXERCISE_SETS_MAX;

/** The set whose numbers one more gets: the last. */
export const setToRepeat = <S>(sets: readonly S[]): S | undefined => sets.at(-1);

/** The only set stays: it cannot be deleted. */
export const isOnlySet = (sets: readonly unknown[]): boolean => sets.length === 1;

/** One more set with the numbers of the last. */
export const addSet = <S extends PlannedSet>(sets: SetList<S>, id: string): SetList<S> => {
  const last = setToRepeat(sets);
  return last === undefined ? sets : [...sets, { ...last, id, isCustomized: false }];
};

/** The list without the set at `index`. */
export const removeSet = <S extends PlannedSet>(sets: SetList<S>, index: number): SetList<S> =>
  isOnlySet(sets) ? sets : sets.filter((_set, at) => at !== index);

/** Where the set to open is among those `left` once the open one at `index` is gone: the next, or the last. */
export const placeAfterRemoved = (index: number, left: readonly unknown[]): number =>
  Math.min(index, left.length - 1);

/** The first `count` sets with nothing entered. */
export const emptiedSets = <S extends PlannedSet>(sets: SetList<S>, count: number): SetList<S> =>
  sets.slice(0, count).map((set) => ({ ...set, ...EMPTY_SET_VALUES, isCustomized: false }));

/** How the numbers of a set that have a unit are read. */
export type SetReading = {
  readonly weight: Reading<WeightUnit>;
  readonly distance: Reading<DistanceUnit>;
};

const readWeight = ({ weight, weightUnit }: SetValues, reading: Reading<WeightUnit>) =>
  weight === null || weightUnit === null
    ? {}
    : weightIn(convertWeight(weight, weightUnit, reading), reading.unit);

const readDistance = ({ distance, distanceUnit }: SetValues, reading: Reading<DistanceUnit>) =>
  distance === null || distanceUnit === null
    ? {}
    : distanceIn(convertDistance(distance, distanceUnit, reading), reading.unit);

/** The sets with every weight and distance read as `reading` says; one already in its unit stays. */
export const setsRead = <S extends SetValues>(
  sets: readonly S[],
  reading: SetReading,
): readonly S[] =>
  sets.map((set) => ({
    ...set,
    ...readWeight(set, reading.weight),
    ...readDistance(set, reading.distance),
  }));
