import { textSchema } from '@tally/shared/model';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';

import { columnSpecsOf, storageOf } from './column-spec';

describe('the storage of a row field', () => {
  it.each([
    ['a uuid', z.uuid(), { kind: 'text', nullable: false }],
    ['a plain string', z.string(), { kind: 'text', nullable: false }],
    ['storable text', textSchema, { kind: 'text', nullable: false }],
    ['an ISO timestamp', z.iso.datetime({ offset: true }), { kind: 'text', nullable: false }],
    ['an enum of strings', z.enum(['a', 'b']), { kind: 'text', nullable: false }],
    ['a boolean', z.boolean(), { kind: 'boolean', nullable: false }],
    ['a safe integer', z.int(), { kind: 'integer', nullable: false }],
    ['a refined integer', z.int().refine((n) => n > 0), { kind: 'integer', nullable: false }],
    [
      'a string with validating checks',
      z.string().min(1).max(9).regex(/^a/),
      { kind: 'text', nullable: false },
    ],
    ['a nullable string', z.string().nullable(), { kind: 'text', nullable: true }],
    ['a nullable integer', z.int().nullable(), { kind: 'integer', nullable: true }],
  ])('supports %s', (_form, field, expected) => {
    expect(storageOf(field)).toEqual(expected);
  });

  it.each([
    ['an enum of numbers', z.enum({ A: 1, B: 2 })],
    ['an enum of strings and numbers', z.enum({ A: 'a', B: 1 })],
    ['a number of no format', z.number()],
    ['a bounded number', z.number().min(1)],
    ['a 32-bit integer', z.int32()],
    ['an unsigned 32-bit integer', z.uint32()],
    ['a 64-bit float', z.float64()],
    ['a literal', z.literal('x')],
    ['an optional string', z.string().optional()],
    ['a doubly nullable string', z.string().nullable().nullable()],
    ['a transformed string', z.string().transform((s) => s.length)],
    ['an array', z.array(z.string())],
    ['a date', z.date()],
    ['a bigint', z.bigint()],
    ['an integer whose check changes it', z.int().overwrite((n) => n / 1000)],
    ['a string whose check changes it', z.string().trim()],
    ['a nullable string whose check changes it', z.string().toLowerCase().nullable()],
  ])('refuses %s instead of guessing', (_form, field) => {
    expect(() => storageOf(field)).toThrow(TypeError);
  });
});

describe('column specs of a row schema', () => {
  it('give each field its column, kind, nullability and the key', () => {
    const schema = z.object({
      rowId: z.uuid(),
      label: z.string().nullable(),
      count: z.int(),
      isOn: z.boolean(),
    });
    expect(columnSpecsOf(schema, 'rowId')).toEqual([
      { name: 'row_id', kind: 'text', nullable: false, primaryKey: true },
      { name: 'label', kind: 'text', nullable: true, primaryKey: false },
      { name: 'count', kind: 'integer', nullable: false, primaryKey: false },
      { name: 'is_on', kind: 'boolean', nullable: false, primaryKey: false },
    ]);
  });
});
