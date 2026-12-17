import { z } from 'zod';
import { describe, expect, it } from 'vitest';

import { columnSpecsOf } from './column-spec';

describe('column specs of a row schema', () => {
  it('give each field its column, kind, nullability and the key', () => {
    const schema = z.object({
      rowId: z.uuid(),
      label: z.string().nullable(),
      mode: z.enum(['a', 'b']),
      count: z.int(),
      weightKg: z.number(),
      isOn: z.boolean(),
    });
    expect(columnSpecsOf(schema, 'rowId')).toEqual([
      { name: 'row_id', kind: 'text', nullable: false, primaryKey: true },
      { name: 'label', kind: 'text', nullable: true, primaryKey: false },
      { name: 'mode', kind: 'text', nullable: false, primaryKey: false },
      { name: 'count', kind: 'integer', nullable: false, primaryKey: false },
      { name: 'weight_kg', kind: 'real', nullable: false, primaryKey: false },
      { name: 'is_on', kind: 'boolean', nullable: false, primaryKey: false },
    ]);
  });

  it('refuse a field type with no storage kind instead of guessing one', () => {
    expect(() =>
      columnSpecsOf(z.object({ id: z.uuid(), tags: z.array(z.string()) }), 'id'),
    ).toThrow(TypeError);
  });
});
