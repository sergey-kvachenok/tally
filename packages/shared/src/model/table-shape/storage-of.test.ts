import { describe, expect, it } from 'vitest';
import { z } from 'zod';

import { textSchema } from '../row-fields';
import { noneOrAtLeastSchema } from './scalar-domain';
import { storageOf } from './storage-of';

const domain = noneOrAtLeastSchema({ none: 0, min: 3 }, 'too_short');

describe('the storage of a row field', () => {
  it.each([
    ['a uuid', z.uuid(), { kind: 'uuid', nullable: false, check: null }],
    ['a plain string', z.string(), { kind: 'text', nullable: false, check: null }],
    ['a UTC timestamp', z.iso.datetime(), { kind: 'timestamp', nullable: false, check: null }],
    [
      'a timestamp with an offset',
      z.iso.datetime({ offset: true }),
      { kind: 'timestamp', nullable: false, check: null },
    ],
    [
      'an enum of strings',
      z.enum(['a', 'b']),
      { kind: 'text', nullable: false, check: { kind: 'one_of', values: ['a', 'b'] } },
    ],
    ['a boolean', z.boolean(), { kind: 'boolean', nullable: false, check: null }],
    ['a 32-bit integer', z.int32(), { kind: 'integer', nullable: false, check: null }],
    [
      'a registered domain',
      domain,
      { kind: 'integer', nullable: false, check: { kind: 'none_or_at_least', none: 0, min: 3 } },
    ],
    [
      'a nullable registered domain',
      domain.nullable(),
      { kind: 'integer', nullable: true, check: { kind: 'none_or_at_least', none: 0, min: 3 } },
    ],
    ['a nullable string', z.string().nullable(), { kind: 'text', nullable: true, check: null }],
    ['a nullable integer', z.int32().nullable(), { kind: 'integer', nullable: true, check: null }],
  ])('supports %s', (_form, field, expected) => {
    expect(storageOf(field)).toEqual(expected);
  });

  it.each([
    ['an enum of numbers', z.enum({ A: 1, B: 2 })],
    ['an enum of strings and numbers', z.enum({ A: 'a', B: 1 })],
    ['a number of no format', z.number()],
    ['a bounded number', z.number().min(1)],
    ['a safe integer, wider than a Postgres integer', z.int()],
    ['an unsigned 32-bit integer', z.uint32()],
    ['a 64-bit float', z.float64()],
    ['a literal', z.literal('x')],
    ['an optional string', z.string().optional()],
    ['a doubly nullable string', z.string().nullable().nullable()],
    ['a transformed string', z.string().transform((s) => s.length)],
    ['an array', z.array(z.string())],
    ['a date', z.date()],
    ['a bigint', z.bigint()],
    ['an email', z.email()],
    ['a timestamp without a zone', z.iso.datetime({ local: true })],
    ['a string with a length or a pattern', z.string().min(1).max(9).regex(/^a/)],
    ['storable text, a refine with no registered domain', textSchema],
    ['an integer refined with no registered domain', z.int32().refine((n) => n > 0)],
    ['a domain with a check added', domain.max(10)],
    ['a domain with a refine on its nullable', domain.nullable().refine((n) => n !== 1)],
    ['an integer whose check changes it', z.int32().overwrite((n) => n * 2)],
    ['a string whose check changes it', z.string().trim()],
    ['a nullable string whose check changes it', z.string().toLowerCase().nullable()],
  ])('refuses %s instead of guessing', (_form, field) => {
    expect(() => storageOf(field)).toThrow(TypeError);
  });
});
