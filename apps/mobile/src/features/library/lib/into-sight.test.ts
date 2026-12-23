import { describe, expect, it } from 'vitest';

import { offsetIntoSight } from './into-sight';

// Requirements 4.6: a marked row below the screen or under the message is scrolled to the middle.
describe('a marked row', () => {
  const seen = (rowY: number, offset = 0) =>
    offsetIntoSight({
      row: { y: rowY, height: 60 },
      list: { y: 200, height: 560 },
      offset,
      covered: 80,
    });

  it.each([
    ['first in the list', 200, 0, null],
    ['right above the message', 620, 0, null],
    ['partly under the message', 621, 0, 171],
    ['below the screen', 1400, 0, 950],
    ['above what is shown of a scrolled list', 100, 500, 150],
    ['near the beginning, where the middle is out of reach', 150, 60, 0],
  ])('%s', (_, rowY, offset, expected) => {
    expect(seen(rowY, offset)).toBe(expected);
  });
});
