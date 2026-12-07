import { describe, expect, it } from 'vitest';

import { formatNumber, rowColumns } from './format-value';

describe('row values', () => {
  it('uses the locale separator and at most two decimals', () => {
    expect(formatNumber('ru', 82.5)).toBe('82,5');
    expect(formatNumber('en', 82.5)).toBe('82.5');
    expect(formatNumber('pl', 1000)).toBe('1000');
  });

  it('shows weight and reps, or the time of a timed set', () => {
    expect(rowColumns('ru', { weightKg: 100, reps: 8, seconds: null }, 'kg', false)).toEqual([
      '100',
      '8',
    ]);
    expect(rowColumns('en', { weightKg: 100, reps: 8, seconds: null }, 'lb', false)).toEqual([
      '220.46',
      '8',
    ]);
    expect(rowColumns('ru', { weightKg: null, reps: null, seconds: 75 }, 'kg', true)).toEqual([
      '1:15',
      '',
    ]);
    expect(rowColumns('ru', null, 'kg', false)).toEqual(['', '']);
  });
});
