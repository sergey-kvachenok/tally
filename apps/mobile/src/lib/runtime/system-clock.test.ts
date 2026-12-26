import { localDayOf } from '@tally/shared/workout';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { systemZone } from './system-clock';

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('the zone of the phone', () => {
  // The start of a workout at 23:50 and at 00:10 of that place.
  it.each([
    ['Europe/Minsk', '2026-12-26T20:50:00.000Z', '2026-12-26'],
    ['Europe/Minsk', '2026-12-26T21:10:00.000Z', '2026-12-27'],
    ['America/New_York', '2026-07-05T03:50:00.000Z', '2026-07-04'],
    ['America/New_York', '2026-07-05T04:10:00.000Z', '2026-07-05'],
    ['America/New_York', '2026-12-27T04:50:00.000Z', '2026-12-26'],
  ])('in %s it is at %s the day %s', (place, at, day) => {
    vi.stubEnv('TZ', place);
    expect(localDayOf(new Date(at), systemZone)).toBe(day);
  });
});
