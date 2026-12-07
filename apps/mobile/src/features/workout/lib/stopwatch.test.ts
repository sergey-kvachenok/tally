import { describe, expect, it } from 'vitest';

import { elapsedSec, formatDuration, signalsDue } from './stopwatch';

describe('stopwatch', () => {
  it('counts whole seconds up from the start', () => {
    expect(elapsedSec('2026-01-05T10:00:00.000Z', Date.parse('2026-01-05T10:01:30.900Z'))).toBe(90);
    expect(elapsedSec('2026-01-05T10:00:00.000Z', Date.parse('2026-01-05T09:59:00.000Z'))).toBe(0);
  });

  it('signals at the target and every interval over it', () => {
    expect(signalsDue(59, 60, 10)).toBe(0);
    expect(signalsDue(60, 60, 10)).toBe(1);
    expect(signalsDue(69, 60, 10)).toBe(1);
    expect(signalsDue(90, 60, 10)).toBe(4);
    expect(signalsDue(600, 60, null)).toBe(1);
    expect(signalsDue(600, null, 10)).toBe(0);
  });

  it('formats m:ss', () => {
    expect(formatDuration(90)).toBe('1:30');
    expect(formatDuration(5)).toBe('0:05');
  });
});
