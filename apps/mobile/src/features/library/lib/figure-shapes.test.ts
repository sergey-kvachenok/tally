import { MUSCLE_GROUP } from '@tally/shared/model';
import { describe, expect, it } from 'vitest';

import { figureParts } from './figure-shapes';

describe('the figure of a muscle group', () => {
  it.each([
    ['biceps', 'arms', 'chest'],
    ['triceps', 'arms', 'upperBack'],
    ['quads', 'thighsFront', 'hips'],
    ['hamstrings', 'thighsBack', 'glutes'],
  ] as const)('%s: the marked part on its side of the body', (group, marked, alsoSeen) => {
    const parts = figureParts(group);
    expect(parts.filter(({ isMarked }) => isMarked).map(({ part }) => part)).toEqual([marked]);
    expect(parts.map(({ part }) => part)).toContain(alsoSeen);
  });

  it('no two groups look the same', () => {
    const looks = Object.values(MUSCLE_GROUP).map((group) => JSON.stringify(figureParts(group)));
    expect(new Set(looks).size).toBe(12);
  });
});
