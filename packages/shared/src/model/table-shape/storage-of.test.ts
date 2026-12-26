import { describe, expect, it } from 'vitest';
import { z } from 'zod';

import { timestampSchema } from '../row-fields';
import {
  calendarDaySchema,
  decimalBetweenSchema,
  filledTextSchema,
  type NoneOrAtLeast,
  noneOrAtLeastSchema,
  wholeBetweenSchema,
} from './scalar-domain';
import { storageOf } from './storage-of';

const text = filledTextSchema({ maxLength: 3 }, 'wrong_text');
const decimal = decimalBetweenSchema({ min: -9.99, max: 9.99, scale: 2 }, 'wrong_number');
const whole = wholeBetweenSchema({ min: 1, max: 9 }, 'wrong_number');
const day = calendarDaySchema({ min: '2000-01-01' }, 'not_a_day');
const domain = noneOrAtLeastSchema({ none: 0, min: 3 }, 'too_short');

describe('the storage of a row field', () => {
  it.each([
    ['a uuid', z.uuid(), { kind: 'uuid', nullable: false, check: null }],
    ['a plain string', z.string(), { kind: 'text', nullable: false, check: null }],
    [
      'a stored timestamp',
      timestampSchema,
      { kind: 'timestamp', nullable: false, check: { kind: 'stored_instant' } },
    ],
    [
      'a nullable stored timestamp',
      timestampSchema.nullable(),
      { kind: 'timestamp', nullable: true, check: { kind: 'stored_instant' } },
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
    [
      'a bounded text',
      text,
      { kind: 'text', nullable: false, check: { kind: 'filled_text', maxLength: 3 } },
    ],
    [
      'a nullable decimal number',
      decimal.nullable(),
      {
        kind: 'decimal',
        nullable: true,
        check: { kind: 'decimal_between', min: -9.99, max: 9.99, scale: 2 },
      },
    ],
    [
      'a bounded whole number',
      whole,
      { kind: 'integer', nullable: false, check: { kind: 'whole_between', min: 1, max: 9 } },
    ],
    [
      'a day of the calendar',
      day,
      { kind: 'text', nullable: false, check: { kind: 'calendar_day', min: '2000-01-01' } },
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
    ['a safe integer, wider than 32 bits', z.int()],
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
    ['a version-specific uuid', z.uuidv4()],
    ['a guid', z.guid()],
    [
      'a millisecond UTC timestamp built anew, without the year bound',
      z.iso.datetime({ precision: 3 }),
    ],
    ['a timestamp of any precision', z.iso.datetime()],
    ['a timestamp of microseconds', z.iso.datetime({ precision: 6 })],
    ['a timestamp with an offset', z.iso.datetime({ precision: 3, offset: true })],
    ['a timestamp without a zone', z.iso.datetime({ precision: 3, local: true })],
    ['a stored timestamp with a check added', timestampSchema.max(30)],
    [
      'a stored timestamp with a refine on its nullable',
      timestampSchema.nullable().refine(Boolean),
    ],
    ['a string with a length or a pattern', z.string().min(1).max(9).regex(/^a/)],
    ['a refine with no registered domain', z.string().refine((value) => value !== '')],
    ['an integer refined with no registered domain', z.int32().refine((n) => n > 0)],
    ['a domain with a check added', domain.max(10)],
    ['a domain with a refine added', domain.refine((n) => n !== 4)],
    ['a bounded text with a check added', text.max(2)],
    ['a day of the calendar built by hand', z.iso.date()],
    ['a decimal number with a check added', decimal.min(0)],
    ['a hand-built look-alike of a domain', z.int32().refine((n) => n === 0 || n >= 3)],
    [
      'a refine registered with a descriptor elsewhere',
      z
        .int32()
        .refine((n) => n < 0)
        .register(z.registry<NoneOrAtLeast>(), { none: 0, min: 5 }),
    ],
    ['a domain with a refine on its nullable', domain.nullable().refine((n) => n !== 1)],
    ['an integer whose check changes it', z.int32().overwrite((n) => n * 2)],
    ['a string whose check changes it', z.string().trim()],
    ['a nullable string whose check changes it', z.string().toLowerCase().nullable()],
  ])('refuses %s instead of guessing', (_form, field) => {
    expect(() => storageOf(field)).toThrow(TypeError);
  });
});

describe('a registered domain', () => {
  it('keeps the descriptor it was built with', () => {
    const input = { none: 0, min: 3 };
    const built = noneOrAtLeastSchema(input, 'too_short');
    input.min = 10;
    expect(built.safeParse(5).success).toBe(true);
    expect(storageOf(built).check).toEqual({ kind: 'none_or_at_least', none: 0, min: 3 });
  });
});

describe('the values of a registered domain', () => {
  it.each([
    [decimal, [0, 9.99, -9.99, 1.1, 0.01], [9.999, 10, -10, 0.005, Number.NaN, '1']],
    [whole, [1, 9], [0, 10, 1.5]],
    [
      day,
      ['2000-01-01', '2028-02-29'],
      ['1999-12-31', '2026-02-29', '2026-1-5', '2026-01-05T10:00:00.000Z', ''],
    ],
    [text, ['abc', ' a ', '💪💪💪'], ['', '  ', '\u00a0', 'abcd', 'a\u0000']],
  ] as const)('%#: takes the ones inside and refuses the others', (schema, inside, outside) => {
    for (const value of inside) expect(schema.safeParse(value).success, String(value)).toBe(true);
    for (const value of outside) expect(schema.safeParse(value).success, String(value)).toBe(false);
  });
});
