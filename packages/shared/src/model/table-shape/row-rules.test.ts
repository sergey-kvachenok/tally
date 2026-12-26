import { describe, expect, it } from 'vitest';
import { z } from 'zod';

import { testIsoAt } from '../../testing';
import { keepsRowRules, type RowRule } from './row-rules';

const RULES: readonly RowRule[] = [
  { when: 'isOwn', field: 'name', must: 'set' },
  { when: 'isOwn', field: 'choice', must: 'empty' },
];
const schema = z
  .object({ isOwn: z.boolean(), name: z.string().nullable(), choice: z.string().nullable() })
  .superRefine(keepsRowRules(RULES));

const stated = z
  .object({ state: z.string(), end: z.string().nullable() })
  .superRefine(keepsRowRules([{ when: 'state', is: 'runs', field: 'end', must: 'empty' }]));

const oneOfTwo = z
  .object({ muscle: z.string().nullable(), own: z.string().nullable() })
  .superRefine(keepsRowRules([{ exactlyOne: ['muscle', 'own'] }]));

const AT = testIsoAt(0);
const span = z
  .object({ start: z.string().nullable(), end: z.string().nullable() })
  .superRefine(keepsRowRules([{ field: 'end', notBefore: 'start' }]));

describe('the rules between the fields of a row', () => {
  it.each([
    ['a flag that is off asks nothing', { isOwn: false, name: null, choice: 'a' }, []],
    ['every rule kept', { isOwn: true, name: 'x', choice: null }, []],
    ['the needed field is empty', { isOwn: true, name: null, choice: null }, ['name']],
    ['the other field is set', { isOwn: true, name: 'x', choice: 'a' }, ['choice']],
  ])('%s', (_case, row, broken) => {
    const parsed = schema.safeParse(row);
    expect(parsed.error?.issues.map((issue) => issue.path.join()) ?? []).toEqual(broken);
  });

  it.each([
    ['the value, and the field is empty', { state: 'runs', end: null }, []],
    ['the value, and the field is set', { state: 'runs', end: AT }, ['end']],
    ['another value asks nothing', { state: 'over', end: AT }, []],
  ])('while a field holds a value: %s', (_case, row, broken) => {
    const parsed = stated.safeParse(row);
    expect(parsed.error?.issues.map((issue) => issue.path.join()) ?? []).toEqual(broken);
  });

  it.each([
    ['no end', { start: AT, end: null }, []],
    ['an end at the start', { start: AT, end: AT }, []],
    ['an end after it', { start: AT, end: testIsoAt(1) }, []],
    ['neither', { start: null, end: null }, []],
    ['an end before the start', { start: testIsoAt(1), end: AT }, ['end']],
    ['an end without a start', { start: null, end: AT }, ['end']],
  ])('an end is not before the start: %s', (_case, row, broken) => {
    const parsed = span.safeParse(row);
    expect(parsed.error?.issues.map((issue) => issue.path.join()) ?? []).toEqual(broken);
  });

  it.each([
    ['the first of them', { muscle: 'chest', own: null }, []],
    ['the second', { muscle: null, own: 'x' }, []],
    ['none', { muscle: null, own: null }, ['muscle', 'own']],
    ['both', { muscle: 'chest', own: 'x' }, ['muscle', 'own']],
  ])('exactly one is set: %s', (_case, row, broken) => {
    const parsed = oneOfTwo.safeParse(row);
    expect(parsed.error?.issues.map((issue) => issue.path.join()) ?? []).toEqual(broken);
  });
});
