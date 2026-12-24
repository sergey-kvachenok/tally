import { describe, expect, it } from 'vitest';
import { z } from 'zod';

import { keepsRowRules, type RowRule } from './row-rules';

const RULES: readonly RowRule[] = [
  { when: 'isOwn', field: 'name', must: 'set' },
  { when: 'isOwn', field: 'choice', must: 'empty' },
];
const schema = z
  .object({ isOwn: z.boolean(), name: z.string().nullable(), choice: z.string().nullable() })
  .superRefine(keepsRowRules(RULES));

const oneOfTwo = z
  .object({ muscle: z.string().nullable(), own: z.string().nullable() })
  .superRefine(keepsRowRules([{ exactlyOne: ['muscle', 'own'] }]));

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
    ['the first of them', { muscle: 'chest', own: null }, []],
    ['the second', { muscle: null, own: 'x' }, []],
    ['none', { muscle: null, own: null }, ['muscle', 'own']],
    ['both', { muscle: 'chest', own: 'x' }, ['muscle', 'own']],
  ])('exactly one is set: %s', (_case, row, broken) => {
    const parsed = oneOfTwo.safeParse(row);
    expect(parsed.error?.issues.map((issue) => issue.path.join()) ?? []).toEqual(broken);
  });
});
