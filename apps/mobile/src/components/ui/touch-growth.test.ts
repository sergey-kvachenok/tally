import { expect, it } from 'vitest';

import { touchGrowth } from './touch-growth';

it.each([
  ['a half on each side', 12, {}, { top: 6, bottom: 6 }],
  ['more room than needed changes nothing', 12, { top: 50, bottom: 50 }, { top: 6, bottom: 6 }],
  ['all of it over the control', 39, { top: 54, bottom: 0 }, { top: 39, bottom: 0 }],
  ['all of it under the control', 14, { top: 0, bottom: 20 }, { top: 0, bottom: 14 }],
  ['no more than the free side has', 39, { top: 25, bottom: 0 }, { top: 25, bottom: 0 }],
  ['what a tight side can take stays its', 28, { top: 40, bottom: 4 }, { top: 24, bottom: 4 }],
  // A neighbour may be near a side that says nothing.
  ['a side that is not named keeps to its half', 16, { bottom: 4 }, { top: 8, bottom: 4 }],
  ['two tight sides end below the least zone', 12, { top: 2, bottom: 2 }, { top: 2, bottom: 2 }],
  ['a control that is high enough', 0, { top: 20, bottom: 0 }, { top: 0, bottom: 0 }],
])('a touch zone grows: %s', (_, missing, room, grown) => {
  expect(touchGrowth(missing, room)).toEqual(grown);
});
