import { describe, expect, it } from 'vitest';

import { bodyWeightEntrySchema } from './body-weight';
import { BODY_WEIGHT_DECIMAL, DISTANCE_M_DECIMAL, SET_WEIGHT_DECIMAL } from './constants';
import { decimalMax, decimalStep } from './row-fields';
import { setSchema } from './set';
import { exerciseStepSchema } from './user-exercise';

// Every decimal field refuses what its numeric(p, s) column would round or overflow.

const { distanceM, inputValue, plannedWeightKg, weightKg } = setSchema.shape;
const accepts = (schema: { safeParse: (v: unknown) => { success: boolean } }, value: number) =>
  schema.safeParse(value).success;

describe('decimal columns', () => {
  it('derive the step and the largest value from precision and scale', () => {
    expect(decimalStep(SET_WEIGHT_DECIMAL)).toBe(0.01);
    expect(decimalMax(SET_WEIGHT_DECIMAL)).toBe(99_999.99);
    expect(decimalStep(DISTANCE_M_DECIMAL)).toBe(0.1);
    expect(decimalMax(DISTANCE_M_DECIMAL)).toBe(9_999_999.9);
    expect(decimalMax(BODY_WEIGHT_DECIMAL)).toBe(999.99);
  });

  it.each([
    ['weightKg', weightKg],
    ['plannedWeightKg', plannedWeightKg],
    ['inputValue', inputValue],
  ])('%s: numeric(7, 2)', (_, schema) => {
    expect(accepts(schema, 102.25)).toBe(true);
    expect(accepts(schema, 0.07)).toBe(true);
    expect(accepts(schema, 99_999.99)).toBe(true);
    expect(accepts(schema, -99_999.99)).toBe(true);
    expect(accepts(schema, 102.255)).toBe(false);
    expect(accepts(schema, 100_000)).toBe(false);
    expect(accepts(schema, -100_000)).toBe(false);
  });

  it('distanceM: numeric(8, 1), never negative', () => {
    expect(accepts(distanceM, 1234.5)).toBe(true);
    expect(accepts(distanceM, 9_999_999.9)).toBe(true);
    expect(accepts(distanceM, 1234.56)).toBe(false);
    expect(accepts(distanceM, 10_000_000)).toBe(false);
    expect(accepts(distanceM, -0.1)).toBe(false);
  });

  it('body weight: numeric(5, 2), positive', () => {
    const { weightKg: bodyWeight } = bodyWeightEntrySchema.shape;
    expect(accepts(bodyWeight, 72.35)).toBe(true);
    expect(accepts(bodyWeight, 999.99)).toBe(true);
    expect(accepts(bodyWeight, 72.355)).toBe(false);
    expect(accepts(bodyWeight, 1000)).toBe(false);
    expect(accepts(bodyWeight, 0)).toBe(false);
  });

  it('exercise step: numeric(5, 2), positive', () => {
    expect(accepts(exerciseStepSchema, 2.5)).toBe(true);
    expect(accepts(exerciseStepSchema, 999.99)).toBe(true);
    expect(accepts(exerciseStepSchema, 1.255)).toBe(false);
    expect(accepts(exerciseStepSchema, 0)).toBe(false);
  });
});
