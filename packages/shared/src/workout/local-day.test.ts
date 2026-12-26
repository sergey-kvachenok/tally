import { describe, expect, it } from 'vitest';

import { localDayOf } from './local-day';

const [MINSK, NEW_YORK] = [180, -300];

describe('the day it is where the phone is', () => {
  it.each([
    ['ten to midnight in Minsk', '2026-12-26T20:50:00.000Z', MINSK, '2026-12-26'],
    ['ten past midnight in Minsk', '2026-12-26T21:10:00.000Z', MINSK, '2026-12-27'],
    ['ten to midnight in New York', '2026-12-27T04:50:00.000Z', NEW_YORK, '2026-12-26'],
    ['ten past midnight in New York', '2026-12-27T05:10:00.000Z', NEW_YORK, '2026-12-27'],
    ['the last evening of a year', '2026-12-31T22:00:00.000Z', MINSK, '2027-01-01'],
    ['a zone of half an hour', '2026-12-26T18:31:00.000Z', 330, '2026-12-27'],
    ['no zone', '2026-12-26T23:59:59.999Z', 0, '2026-12-26'],
  ])('%s', (_name, at, ahead, day) => {
    expect(localDayOf(new Date(at), () => ahead)).toBe(day);
  });

  it('asks for the zone as it is at that instant: summer time comes and goes', () => {
    // Warsaw, which goes from two hours ahead to one at 01:00 UTC.
    const warsaw = (at: Date) => (at.toISOString() < '2026-10-25T01:00:00.000Z' ? 120 : 60);
    expect(localDayOf(new Date('2026-10-24T22:30:00.000Z'), warsaw)).toBe('2026-10-25');
    expect(localDayOf(new Date('2026-10-25T22:30:00.000Z'), warsaw)).toBe('2026-10-25');
  });
});
