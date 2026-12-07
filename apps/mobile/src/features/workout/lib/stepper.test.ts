import { describe, expect, it } from 'vitest';

import { nudge } from './stepper';
import { fromKg, toKg } from './weight-units';

describe('nudge', () => {
  it('starts from the placeholder on the first press', () => {
    expect(nudge(null, 100, 2.5, 1)).toBe(102.5);
    expect(nudge(null, 8, 1, -1)).toBe(7);
  });

  it('steps the typed value and never goes below zero', () => {
    expect(nudge(0.5, 100, 2.5, -1)).toBe(0);
    expect(nudge(62.5, null, 0.5, 1)).toBe(63);
    expect(nudge(null, null, 5, 1)).toBe(5);
  });
});

describe('weight units', () => {
  it('converts kg and lb at the stored precision', () => {
    expect(fromKg(100, 'lb')).toBe(220.46);
    expect(toKg(225, 'lb')).toBe(102.06);
    expect(toKg(82.5, 'kg')).toBe(82.5);
  });
});
