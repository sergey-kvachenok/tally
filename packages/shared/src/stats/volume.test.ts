import { describe, expect, it } from 'vitest';

import { setVolumeKg } from './volume';

describe('setVolumeKg', () => {
  it('multiplies load by reps', () => {
    expect(setVolumeKg(100, 8, false)).toBe(800);
  });
  it('doubles per-side exercises', () => {
    expect(setVolumeKg(20, 10, true)).toBe(400);
  });
});
