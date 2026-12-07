import { describe, expect, it } from 'vitest';

import { dropIndex, moveId } from './drag-order';

describe('dropping a dragged card', () => {
  const heights = [56, 200, 56, 56];

  it('passes a neighbour once over half of its height', () => {
    expect(dropIndex(heights, 0, 90)).toBe(0);
    expect(dropIndex(heights, 0, 110)).toBe(1);
    expect(dropIndex(heights, 0, 240)).toBe(2);
    expect(dropIndex(heights, 3, -30)).toBe(2);
    expect(dropIndex(heights, 3, -1000)).toBe(0);
    expect(dropIndex(heights, 1, 1000)).toBe(3);
  });

  it('moves the id to its new place', () => {
    expect(moveId(['a', 'b', 'c'], 0, 2)).toEqual(['b', 'c', 'a']);
    expect(moveId(['a', 'b', 'c'], 2, 0)).toEqual(['c', 'a', 'b']);
  });
});
