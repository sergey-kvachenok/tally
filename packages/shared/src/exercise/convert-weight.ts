import { WEIGHT_UNIT, type WeightUnit } from '../model/constants';
import { WEIGHT_SCALE } from '../model/exercise-constants';
import type { PerUnit } from '../model/measure-bounds';

const KG_PER_LB = 0.45359237;

/** One of each unit, in kilograms. */
const KG_PER: PerUnit<WeightUnit> = {
  [WEIGHT_UNIT.Kg]: 1,
  [WEIGHT_UNIT.Lb]: KG_PER_LB,
};

/** How a number is read: in `unit`, as a multiple of `step`, on neither side of 0 beyond `most`. */
export type Reading<U extends string> = {
  readonly unit: U;
  readonly step: number;
  readonly most: number;
};

/** A quotient of two decimals has a binary tail, which would make a whole one less by one. */
const TAIL_SCALE = 6;

/**
 * A planned weight read in another unit: converted and rounded to the nearest multiple of the step
 * that is within the bound, so a number that fits its bound fits here too (requirements 2.3, 3.2
 * «Единицы»). In its own unit it stays as it is.
 */
export const convertWeight = (
  weight: number,
  from: WeightUnit,
  { unit, step, most }: Reading<WeightUnit>,
): number => {
  if (from === unit) return weight;
  const steps = Math.round((weight * KG_PER[from]) / KG_PER[unit] / step);
  const mostSteps = Math.floor(Number((most / step).toFixed(TAIL_SCALE)));
  const within = Math.min(Math.max(steps, -mostSteps), mostSteps);
  // A product of a decimal step has a binary tail; a stored weight has none.
  return Number((within * step).toFixed(WEIGHT_SCALE));
};
