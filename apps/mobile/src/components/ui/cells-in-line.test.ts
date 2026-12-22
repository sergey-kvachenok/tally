import { describe, expect, it } from 'vitest';

import { cellsInLine } from './cells-in-line';

describe('cellsInLine', () => {
  it.each([
    ['as many as asked for when they fit', { width: 320, gap: 10, least: 100, most: 3 }, 3],
    ['fewer when the least cell grew', { width: 319, gap: 10, least: 100, most: 3 }, 2],
    [
      'one, even when the least cell is wider than the line',
      { width: 90, gap: 10, least: 200, most: 3 },
      1,
    ],
    ['no more than asked for on a wide screen', { width: 900, gap: 10, least: 100, most: 3 }, 3],
  ])('%s', (_, line, expected) => {
    expect(cellsInLine(line)).toBe(expected);
  });
});
