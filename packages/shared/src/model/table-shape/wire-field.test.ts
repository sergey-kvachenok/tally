import { describe, expect, it } from 'vitest';
import { z } from 'zod';

import { wireFieldsOf, wireVariantsOf } from './wire-field';

describe('the wire fields of a schema', () => {
  it('read records, arrays, literals and scalars, optional ones not required', () => {
    const schema = z.object({
      id: z.uuid(),
      label: z.string().nullable(),
      count: z.int32().optional(),
      body: z.record(z.string(), z.unknown()),
      items: z.array(z.string()),
      tag: z.literal('x'),
    });
    expect(wireFieldsOf(schema)).toEqual([
      { field: 'id', kind: 'uuid', nullable: false, required: true },
      { field: 'label', kind: 'text', nullable: true, required: true },
      { field: 'count', kind: 'integer', nullable: false, required: false },
      { field: 'body', kind: 'object', nullable: false, required: true },
      { field: 'items', kind: 'array', nullable: false, required: true },
      { field: 'tag', kind: 'text', nullable: false, required: true },
    ]);
  });

  it('require a field of a union only when every variant has it', () => {
    const schema = z.discriminatedUnion('op', [
      z.object({ op: z.literal('a'), id: z.string(), row: z.record(z.string(), z.unknown()) }),
      z.object({ op: z.literal('b'), id: z.string() }),
    ]);
    expect(wireFieldsOf(schema).map(({ field, required }) => [field, required])).toEqual([
      ['op', true],
      ['id', true],
      ['row', false],
    ]);
  });

  it('refuse a field that travels two ways, and a form with no kind', () => {
    const twoWays = z.discriminatedUnion('op', [
      z.object({ op: z.literal('a'), id: z.string() }),
      z.object({ op: z.literal('b'), id: z.int32() }),
    ]);
    expect(() => wireFieldsOf(twoWays)).toThrow(TypeError);
    expect(() => wireFieldsOf(z.object({ when: z.date() }))).toThrow(TypeError);
  });

  it('give each form of a union the fields it permits and requires', () => {
    const schema = z.discriminatedUnion('op', [
      z.object({ op: z.literal('a'), id: z.string(), row: z.record(z.string(), z.unknown()) }),
      z.object({ op: z.literal('b'), id: z.string().optional() }),
    ]);
    const forms = wireVariantsOf(schema);
    expect(forms.discriminator).toBe('op');
    expect(
      forms.variants.map(({ name, fields }) => [
        name,
        fields.map(({ field, required }) => `${field}${required ? '' : '?'}`),
      ]),
    ).toEqual([
      ['a', ['op', 'id', 'row']],
      ['b', ['op', 'id?']],
    ]);
    expect(wireVariantsOf(z.object({ id: z.string() })).variants).toEqual([
      { name: null, fields: [{ field: 'id', kind: 'text', nullable: false, required: true }] },
    ]);
  });
});
