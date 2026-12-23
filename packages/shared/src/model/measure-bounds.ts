import { DISTANCE_UNIT, type DistanceUnit, WEIGHT_UNIT, type WeightUnit } from './constants';

// The most a measured number of an exercise may be, in each of its units (requirements 2.3): the same
// real amount, so a number that fits still fits when it is read in the other unit.

export type PerUnit<U extends string> = Readonly<Record<U, number>>;

export const WEIGHT_MAX: PerUnit<WeightUnit> = { [WEIGHT_UNIT.Kg]: 1_000, [WEIGHT_UNIT.Lb]: 2_205 };
/** An added weight, taken off as much as put on. */
export const ADDED_WEIGHT_MAX: PerUnit<WeightUnit> = {
  [WEIGHT_UNIT.Kg]: 300,
  [WEIGHT_UNIT.Lb]: 660,
};
export const WEIGHT_STEP_MAX: PerUnit<WeightUnit> = {
  [WEIGHT_UNIT.Kg]: 50,
  [WEIGHT_UNIT.Lb]: 110,
};
export const DISTANCE_MAX: PerUnit<DistanceUnit> = {
  [DISTANCE_UNIT.Km]: 1_000,
  [DISTANCE_UNIT.Mi]: 621.4,
};

/** The most in any unit: what a stored field holds alone, without the field of its unit. */
export const mostInAnyUnit = (bounds: Readonly<Record<string, number>>): number =>
  Math.max(...Object.values(bounds));
