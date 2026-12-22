import { describe, expect, it } from 'vitest';

import { compareNames } from './compare-names';

describe('compareNames', () => {
  it.each([
    ['ru', ['Жим', 'елка', 'Ёлки', 'Ель', 'Ежи'], ['Ежи', 'елка', 'Ёлки', 'Ель', 'Жим']],
    ['pl', ['Mostek', 'Łydki', 'Lina', 'Ławka'], ['Lina', 'Ławka', 'Łydki', 'Mostek']],
    ['en', ['squat', 'Plank', 'Push-up'], ['Plank', 'Push-up', 'squat']],
  ] as const)('orders names by the alphabet of the language: %s', (locale, names, ordered) => {
    expect([...names].sort((a, b) => compareNames(locale, a, b))).toEqual(ordered);
  });
});
