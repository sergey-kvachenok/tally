import { describe, expect, it } from 'vitest';

import type { PlannedSet } from '../model/exercise';
import { testUuid } from '../testing';
import {
  addSet,
  editSet,
  emptiedSets,
  newSet,
  placeAfterRemoved,
  removeSet,
  setsRead,
  weightIn,
} from './set-editor';

const set = (n: number, reps: number | null, isCustomized = false): PlannedSet => ({
  ...newSet(testUuid(n)),
  reps,
  isCustomized,
});
/** «8 · 8 · 6*»: a star marks a set changed by itself. */
const shown = (sets: readonly PlannedSet[]): string =>
  sets
    .map(({ reps, isCustomized }) => `${String(reps ?? '—')}${isCustomized ? '*' : ''}`)
    .join(' · ');

const THREE = [set(1, 8), set(2, 8), set(3, 8)];

describe('the set editor', () => {
  it('a change of the first set reaches every one nobody changed by itself', () => {
    expect(shown(editSet(THREE, 0, { reps: 10 }))).toBe('10 · 10 · 10');
  });

  it('a set changed by itself keeps its numbers, and later ones get its change', () => {
    const second = editSet(THREE, 1, { reps: 6 });
    expect(shown(second)).toBe('8 · 6* · 6');
    expect(shown(editSet(second, 0, { reps: 12 }))).toBe('12 · 6* · 12');
  });

  it('writes only the value that changed', () => {
    const [first, second] = editSet(THREE, 0, weightIn(100, 'kg'));
    expect(first).toMatchObject({ weight: 100, weightUnit: 'kg', reps: 8 });
    expect(second).toMatchObject({ weight: 100, weightUnit: 'kg', reps: 8 });
    expect(weightIn(null, 'kg')).toEqual({ weight: null, weightUnit: null });
  });

  it('a new set has the numbers of the last and follows the earlier ones', () => {
    const sets = addSet([set(1, 8), set(2, 6, true)], testUuid(9));
    expect(shown(sets)).toBe('8 · 6* · 6');
    expect(sets.at(-1)?.id).toBe(testUuid(9));
    expect(sets[1]?.id).toBe(testUuid(2));
  });

  it('removes a set, never the only one', () => {
    expect(removeSet(THREE, 1).map(({ id }) => id)).toEqual([testUuid(1), testUuid(3)]);
    expect(removeSet([set(1, 8)], 0)).toHaveLength(1);
    // The next one opens, and after the last one the one before it.
    expect([0, 1, 2].map((index) => placeAfterRemoved(index, removeSet(THREE, index)))).toEqual([
      0, 1, 1,
    ]);
  });

  it('empties the first sets', () => {
    expect(shown(emptiedSets([set(1, 8), set(2, 6, true)], 2))).toBe('— · —');
    expect(shown(emptiedSets(THREE, 1))).toBe('—');
  });

  it('reads every weight in a unit; one already in it is not rounded', () => {
    const sets = [
      { ...set(1, 5), ...weightIn(102.5, 'kg') },
      { ...set(2, 5), ...weightIn(47, 'lb') },
      set(3, 5),
    ];
    expect(
      setsRead(sets, {
        weight: { unit: 'lb', step: 5, most: 2205 },
        distance: { unit: 'mi', step: 0.1, most: 621.4 },
      }).map(({ weight, weightUnit }) => [weight, weightUnit]),
    ).toEqual([
      [225, 'lb'],
      [47, 'lb'],
      [null, null],
    ]);
  });
});
