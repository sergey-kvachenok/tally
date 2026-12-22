import { describe, expect, it } from 'vitest';
import { z } from 'zod';

import { columnSpecsOf } from './column-spec';

const schema = z.object({
  rowId: z.uuid(),
  label: z.string().nullable(),
  count: z.int32(),
  isOn: z.boolean(),
});

describe('column specs of a row schema', () => {
  it('give each field its column, kind, nullability and the key', () => {
    expect(columnSpecsOf(schema, 'rowId')).toEqual([
      { name: 'row_id', kind: 'uuid', nullable: false, check: null, primaryKey: true },
      { name: 'label', kind: 'text', nullable: true, check: null, primaryKey: false },
      { name: 'count', kind: 'integer', nullable: false, check: null, primaryKey: false },
      { name: 'is_on', kind: 'boolean', nullable: false, check: null, primaryKey: false },
    ]);
  });

  it('take a key of several fields in their order and no other', () => {
    const marked = columnSpecsOf(schema, 'rowId', 'count').filter((column) => column.primaryKey);
    expect(marked.map((column) => column.name)).toEqual(['row_id', 'count']);
    expect(() => columnSpecsOf(schema, 'count', 'rowId')).toThrow(TypeError);
  });

  it('mark no key when none is given', () => {
    expect(columnSpecsOf(schema).map((column) => column.primaryKey)).toEqual([
      false,
      false,
      false,
      false,
    ]);
  });
});
