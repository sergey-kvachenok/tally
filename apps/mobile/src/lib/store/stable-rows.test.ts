import { makeSet, testUuid } from '@tally/shared/testing';
import { describe, expect, it } from 'vitest';

import { reuseList, reuseRow } from './stable-rows';

describe('stable rows', () => {
  it('keeps the previous row when every field is identical', () => {
    const previous = makeSet();
    expect(reuseRow(previous, makeSet())).toBe(previous);
    expect(reuseRow(previous, makeSet({ reps: 3 }))).not.toBe(previous);
    expect(reuseRow(previous, null)).toBeNull();
  });

  it('keeps the previous list when no row changed, else shares the unchanged rows', () => {
    const a = makeSet();
    const b = makeSet({ id: testUuid(41), setNo: 2 });
    const previous = [a, b];
    expect(reuseList(previous, [makeSet(), makeSet({ id: testUuid(41), setNo: 2 })])).toBe(
      previous,
    );
    const next = reuseList(previous, [makeSet(), makeSet({ id: testUuid(41), setNo: 2, reps: 1 })]);
    expect(next).not.toBe(previous);
    expect(next[0]).toBe(a);
    expect(next[1]).not.toBe(b);
  });
});
