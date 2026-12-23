import { describe, expect, it } from 'vitest';

import { convertWeight } from './convert-weight';

describe('a planned weight in another unit', () => {
  it.each([
    // The examples of requirements 3.2 «Единицы».
    [100, 'kg', 'lb', 5, 220],
    [102.5, 'kg', 'lb', 5, 225],
    [220, 'lb', 'kg', 2.5, 100],
    [45, 'lb', 'kg', 2, 20],
    [10, 'kg', 'lb', 0.1, 22],
    [-10, 'kg', 'lb', 5, -20],
    [0.5, 'kg', 'lb', 5, 0],
    [-0.5, 'kg', 'lb', 5, 0],
    [0, 'kg', 'lb', 5, 0],
  ] as const)('%s %s in %s by %s reads %s', (weight, from, to, step, expected) => {
    // Not toBe on a product: a stored weight has no binary tail and no negative zero.
    expect(Object.is(convertWeight(weight, from, to, step), expected)).toBe(true);
  });

  it('stays as it is in its own unit, whatever the step', () => {
    expect(convertWeight(101.3, 'kg', 'kg', 5)).toBe(101.3);
  });
});
