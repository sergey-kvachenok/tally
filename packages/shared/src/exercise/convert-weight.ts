import { WEIGHT_UNIT, type WeightUnit } from '../model/constants';
import { WEIGHT_SCALE } from '../model/exercise-constants';

const KG_PER_LB = 0.45359237;

/** One of each unit, in kilograms. */
const KG_PER: Readonly<Record<WeightUnit, number>> = {
  [WEIGHT_UNIT.Kg]: 1,
  [WEIGHT_UNIT.Lb]: KG_PER_LB,
};

/**
 * A planned weight read in another unit: converted and rounded to the nearest multiple of `step`, a
 * step of the unit read (requirements 3.2 «Единицы»). In its own unit it stays as it is.
 */
export const convertWeight = (
  weight: number,
  from: WeightUnit,
  to: WeightUnit,
  step: number,
): number => {
  if (from === to) return weight;
  const steps = Math.round((weight * KG_PER[from]) / KG_PER[to] / step);
  // A product of a decimal step has a binary tail; a stored weight has none.
  return Number((steps * step).toFixed(WEIGHT_SCALE));
};
