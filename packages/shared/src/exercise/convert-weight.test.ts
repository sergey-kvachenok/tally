import { describe, expect, it } from 'vitest';

import { convertWeight } from './convert-weight';

const FAR = 10_000;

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
    expect(Object.is(convertWeight(weight, from, { unit: to, step, most: FAR }), expected)).toBe(
      true,
    );
  });

  it('stays as it is in its own unit, whatever the step', () => {
    expect(convertWeight(101.3, 'kg', { unit: 'kg', step: 5, most: FAR })).toBe(101.3);
  });

  // The bounds of requirements 2.3; the steps are the default ones and the ones offered.
  it.each([
    [1000, 'kg', 'lb', 5, 2205, 2205],
    [1000, 'kg', 'lb', 10, 2205, 2200],
    [1000, 'kg', 'lb', 2.5, 2205, 2205],
    [2205, 'lb', 'kg', 2.5, 1000, 1000],
    [2205, 'lb', 'kg', 2, 1000, 1000],
    [2205, 'lb', 'kg', 5, 1000, 1000],
    // 1001 kg would be nearer, and beyond the bound.
    [2205, 'lb', 'kg', 7, 1000, 994],
    [300, 'kg', 'lb', 5, 660, 660],
    [-300, 'kg', 'lb', 5, 660, -660],
    // 661 lb would be nearer.
    [300, 'kg', 'lb', 1, 660, 660],
    [-300, 'kg', 'lb', 1, 660, -660],
    [660, 'lb', 'kg', 2.5, 300, 300],
    [-660, 'lb', 'kg', 2.5, 300, -300],
  ] as const)('%s %s in %s by %s, at most %s, reads %s', (weight, from, unit, step, most, read) => {
    expect(convertWeight(weight, from, { unit, step, most })).toBe(read);
  });
});
