import { describe, expect, it } from 'vitest';

import { formatRunningTime } from './minutes-seconds';

describe('a running time', () => {
  it.each([
    [0, '0:00'],
    [59, '0:59'],
    [754, '12:34'],
    [3599, '59:59'],
    [3600, '1:00:00'],
    [3723, '1:02:03'],
    [36_000, '10:00:00'],
  ])('%i seconds are %s', (sec, shown) => {
    expect(formatRunningTime(sec)).toBe(shown);
  });
});
