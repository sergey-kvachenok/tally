import { localDayOf } from '@tally/shared/workout';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { systemZone } from './system-clock';

const dayAt = (at: string) => localDayOf(new Date(at), systemZone);

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe('the zone of the phone', () => {
  it.each([
    // Ten to midnight and ten past it.
    ['Europe/Minsk', '2026-12-26T20:50:00.000Z', '2026-12-26'],
    ['Europe/Minsk', '2026-12-26T21:10:00.000Z', '2026-12-27'],
    ['America/New_York', '2026-07-05T03:50:00.000Z', '2026-07-04'],
    ['America/New_York', '2026-07-05T04:10:00.000Z', '2026-07-05'],
    ['America/New_York', '2026-12-27T04:50:00.000Z', '2026-12-26'],
    // The last thousandth of a day, and midnight itself.
    ['Europe/Warsaw', '2026-12-31T22:59:59.999Z', '2026-12-31'],
    ['Europe/Warsaw', '2026-12-31T23:00:00.000Z', '2027-01-01'],
    // A zone with a half hour, and one with three quarters.
    ['Asia/Kolkata', '2026-12-26T18:29:59.999Z', '2026-12-26'],
    ['Asia/Kolkata', '2026-12-26T18:30:00.000Z', '2026-12-27'],
    ['Asia/Kathmandu', '2026-12-26T18:15:00.000Z', '2026-12-27'],
    // The day the clock goes back in Warsaw, 25 hours long, and the one it goes forward, 23 hours long.
    ['Europe/Warsaw', '2026-10-24T22:00:00.000Z', '2026-10-25'],
    ['Europe/Warsaw', '2026-10-25T22:59:59.999Z', '2026-10-25'],
    ['Europe/Warsaw', '2026-10-25T23:00:00.000Z', '2026-10-26'],
    ['Europe/Warsaw', '2026-03-28T23:00:00.000Z', '2026-03-29'],
    ['Europe/Warsaw', '2026-03-29T21:59:59.999Z', '2026-03-29'],
    ['Europe/Warsaw', '2026-03-29T22:00:00.000Z', '2026-03-30'],
  ])('in %s it is at %s the day %s', (place, at, day) => {
    vi.stubEnv('TZ', place);
    expect(dayAt(at)).toBe(day);
  });

  it('is the one the phone has now, while the clock of the engine is still in the one before', () => {
    // As Hermes was seen to answer after a flight from Warsaw to New York with the app alive.
    vi.spyOn(Date.prototype, 'getTimezoneOffset').mockReturnValue(-60);
    const evening = '2026-12-27T00:30:00.000Z';
    vi.stubEnv('TZ', 'Europe/Warsaw');
    expect(dayAt(evening)).toBe('2026-12-27');
    vi.stubEnv('TZ', 'America/New_York');
    expect(dayAt(evening)).toBe('2026-12-26');
  });

  it('is read the same on a phone with another calendar and other digits', () => {
    const { DateTimeFormat } = Intl;
    vi.spyOn(Intl, 'DateTimeFormat').mockImplementation(function (locale, options) {
      return new DateTimeFormat(locale ?? 'th-TH-u-nu-thai', options);
    });
    vi.stubEnv('TZ', 'Europe/Minsk');
    expect(dayAt('2026-12-26T21:10:00.000Z')).toBe('2026-12-27');
  });
});
