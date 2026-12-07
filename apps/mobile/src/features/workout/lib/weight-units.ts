import { WEIGHT_UNIT, type WeightUnit } from '@tally/shared/model';

import { KG_PER_LB, WEIGHT_FRACTION_DIGITS } from '../constants';

// Weights are stored in kg to 0.01; the screen shows and steps in the display unit
// (requirements "Weight units": the step belongs to the unit and is never converted).

const SCALE = 10 ** WEIGHT_FRACTION_DIGITS;

/** Rounded to the stored precision (0.01). */
export const roundWeight = (value: number): number => Math.round(value * SCALE) / SCALE;

/** kg → the display unit. */
export const fromKg = (kg: number, unit: WeightUnit): number =>
  roundWeight(unit === WEIGHT_UNIT.Kg ? kg : kg / KG_PER_LB);

/** A value in `unit` → kg. */
export const toKg = (value: number, unit: WeightUnit): number =>
  roundWeight(unit === WEIGHT_UNIT.Kg ? value : value * KG_PER_LB);
