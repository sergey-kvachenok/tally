import { describe, expect, it } from 'vitest';

import { offsetUnder } from './edge-scroll';

/** After 20 ms over a list seen from 100 to 500, scrolled by 300 of 1000. */
const after20 = (finger: number, scrolled = { offset: 300, end: 1000 }) =>
  offsetUnder(finger, { top: 100, bottom: 500 }, scrolled, 20);

describe('offsetUnder', () => {
  it('scrolls nothing for a finger away from the edges', () => {
    expect([after20(164), after20(300), after20(436)]).toEqual([300, 300, 300]);
  });

  it('goes the way of the edge, faster the nearer it is, and no faster beyond it', () => {
    expect([after20(468), after20(500), after20(900)]).toEqual([306, 312, 312]);
    expect([after20(132), after20(100), after20(-50)]).toEqual([294, 288, 288]);
  });

  it('ends where the list does', () => {
    expect(after20(500, { offset: 995, end: 1000 })).toBe(1000);
    expect(after20(100, { offset: 5, end: 1000 })).toBe(0);
    expect(after20(500, { offset: 0, end: 0 })).toBe(0);
  });

  it('makes no jump after a frame that came late', () => {
    const scrolled = { offset: 300, end: 1000 };
    expect(offsetUnder(500, { top: 100, bottom: 500 }, scrolled, 3000)).toBe(330);
  });

  it('in a list lower than both zones scrolls towards the nearer edge', () => {
    const low = (finger: number) =>
      offsetUnder(finger, { top: 0, bottom: 60 }, { offset: 300, end: 1000 }, 20);
    expect([low(0), low(30), low(60)]).toEqual([288, 300, 312]);
  });
});
