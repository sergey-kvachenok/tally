import { makeSet, testUuid } from '@tally/shared/testing';
import { describe, expect, it } from 'vitest';

import { placeholderOf } from './placeholders';

const set = (n: number, overrides: Parameters<typeof makeSet>[0] = {}) =>
  makeSet({ id: testUuid(100 + n), setNo: n, weightKg: null, reps: null, ...overrides });
const done = (n: number, weightKg: number, reps: number, overrides = {}) =>
  set(n, { status: 'done', weightKg, reps, ...overrides });
const previous = [done(1, 60, 8, { setType: 'warmup' }), done(2, 100, 10), done(3, 100, 9)];

describe('placeholderOf', () => {
  it("takes last time's set with the same number among work sets", () => {
    const card = [set(1), set(2), set(3)];
    expect(placeholderOf(card[0]!, card, previous)).toMatchObject({ weightKg: 100, reps: 10 });
    expect(placeholderOf(card[1]!, card, previous)).toMatchObject({ weightKg: 100, reps: 9 });
  });

  it("a set last time lacked takes last time's last set", () => {
    const card = [set(1), set(2), set(3)];
    expect(placeholderOf(card[2]!, card, previous)).toMatchObject({ weightKg: 100, reps: 9 });
  });

  it('after a done set the next row offers that fact, not last time', () => {
    const card = [done(1, 100, 8), set(2), set(3)];
    expect(placeholderOf(card[1]!, card, previous)).toMatchObject({ weightKg: 100, reps: 8 });
    expect(placeholderOf(card[2]!, card, previous)).toMatchObject({ weightKg: 100, reps: 8 });
  });

  it('a warm-up row never takes a work set and prefers its plan', () => {
    const warm = set(1, { setType: 'warmup', plannedWeightKg: 50, plannedReps: 5 });
    const card = [warm, set(2)];
    expect(placeholderOf(warm, card, previous)).toMatchObject({ weightKg: 50, reps: 5 });
    const bare = set(1, { setType: 'warmup' });
    expect(placeholderOf(bare, [bare], previous)).toMatchObject({ weightKg: 60, reps: 8 });
  });

  it('falls back to the plan, then to nothing', () => {
    const planned = set(1, { plannedWeightKg: 80, plannedReps: 12 });
    expect(placeholderOf(planned, [planned], [])).toMatchObject({ weightKg: 80, reps: 12 });
    expect(placeholderOf(set(1), [set(1)], [])).toBeNull();
  });

  it("a timed set offers last time's seconds", () => {
    const plank = [done(1, 0, 0, { weightKg: null, reps: null, seconds: 60 })];
    expect(placeholderOf(set(1), [set(1)], plank)).toMatchObject({ seconds: 60 });
  });
});
