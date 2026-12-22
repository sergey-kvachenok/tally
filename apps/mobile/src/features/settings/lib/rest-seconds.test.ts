import { describe, expect, it } from 'vitest';

import { formatMinutesSeconds } from './minutes-seconds';
import { nextRest, readRest } from './rest-seconds';

describe('the default rest', () => {
  it('is shown as min:sec', () => {
    expect([0, 5, 90, 600].map(formatMinutesSeconds)).toEqual(['0:00', '0:05', '1:30', '10:00']);
  });

  it('steps by 15 s, down to no rest and never to a rest that cannot be stored', () => {
    expect(nextRest(90, 1)).toBe(105);
    expect(nextRest(90, -1)).toBe(75);
    expect(nextRest(15, -1)).toBe(0);
    expect(nextRest(17, -1)).toBe(0);
    expect(nextRest(0, -1)).toBe(0);
    expect(nextRest(0, 1)).toBe(15);
  });

  it('is typed as min:sec or as seconds; 0:00 is no rest', () => {
    expect(readRest('2:05')).toEqual({ ok: true, sec: 125 });
    expect(readRest('45')).toEqual({ ok: true, sec: 45 });
    expect(readRest('90')).toEqual({ ok: true, sec: 90 });
    expect(readRest('0:00')).toEqual({ ok: true, sec: 0 });
  });

  it('is typed with a dot or a comma for the colon', () => {
    expect(readRest('1.30')).toEqual({ ok: true, sec: 90 });
    expect(readRest('1,30')).toEqual({ ok: true, sec: 90 });
  });

  it('refuses what is not a time, a rest under 5 s, and a number no rest can be', () => {
    for (const text of ['', '1:75', '1.75', '1.7', 'abc', '-15', '1,5', '99999999999'])
      expect(readRest(text), text).toMatchObject({
        ok: false,
        message: { key: 'toast.wrongTime' },
      });
    for (const text of ['0:03', '0.03'])
      expect(readRest(text), text).toEqual({
        ok: false,
        message: { key: 'toast.tooSmall', params: { min: '0:05' } },
      });
  });
});
