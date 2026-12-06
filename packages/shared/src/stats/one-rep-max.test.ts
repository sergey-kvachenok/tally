import { describe, expect, it } from 'vitest';

import { estimateOneRepMax, ONE_REP_MAX_MAX_REPS } from './one-rep-max';

describe('estimateOneRepMax', () => {
  it('returns the weight itself for a single rep', () => {
    expect(estimateOneRepMax(100, 1)).toBe(100);
  });
  it('applies the Epley formula', () => {
    expect(estimateOneRepMax(100, 10)).toBeCloseTo(133.33, 2);
  });
  it('refuses out-of-range input instead of clamping', () => {
    expect(estimateOneRepMax(100, ONE_REP_MAX_MAX_REPS + 1)).toBeNull();
    expect(estimateOneRepMax(0, 5)).toBeNull();
  });
});
