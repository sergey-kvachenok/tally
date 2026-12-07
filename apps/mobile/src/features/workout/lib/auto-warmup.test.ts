import { makeSet, testUuid } from '@tally/shared/testing';
import { describe, expect, it } from 'vitest';

import { autoTypeChanges } from './auto-warmup';

const done = (n: number, weightKg: number, reps: number, overrides = {}) =>
  makeSet({
    id: testUuid(100 + n),
    setNo: n,
    status: 'done',
    weightKg,
    reps,
    typeSource: 'auto',
    ...overrides,
  });

describe('autoTypeChanges', () => {
  it('marks light, short sets before the heaviest as warm-up', () => {
    const sets = [done(1, 120, 5), done(2, 140, 3), done(3, 200, 8)];
    expect(autoTypeChanges(sets)).toEqual([
      { setId: testUuid(101), setType: 'warmup' },
      { setId: testUuid(102), setType: 'warmup' },
    ]);
  });

  it('a pyramid of more reps stays work', () => {
    expect(autoTypeChanges([done(1, 120, 15), done(2, 200, 8)])).toEqual([]);
  });

  it('turns a warm-up back into work when a heavier set no longer qualifies it', () => {
    const sets = [done(1, 120, 5, { setType: 'warmup' }), done(2, 130, 8)];
    expect(autoTypeChanges(sets)).toEqual([{ setId: testUuid(101), setType: 'work' }]);
  });

  it('never touches a manual type', () => {
    const sets = [done(1, 60, 5, { typeSource: 'manual' }), done(2, 200, 8)];
    expect(autoTypeChanges(sets)).toEqual([]);
  });
});
