import { z } from 'zod';

import { snakeOf } from '../column-case';

// Table shapes come from the Zod row schemas (their owner): a column per field, named by the one
// spelling rule (column-case.ts), stored by the field's kind. The kinds name no database, so
// every DDL renderer and the row mapper read the same spec.

export const STORAGE_KIND = {
  Text: 'text',
  Integer: 'integer',
  Real: 'real',
  Boolean: 'boolean',
} as const;
export type StorageKind = (typeof STORAGE_KIND)[keyof typeof STORAGE_KIND];

export type ColumnSpec = {
  readonly name: string;
  readonly kind: StorageKind;
  readonly nullable: boolean;
  readonly primaryKey: boolean;
};

/** A field's storage kind; a field of any other type is refused loudly, never guessed. */
const kindOf = (field: z.core.$ZodType): StorageKind => {
  const type = field._zod.def.type;
  switch (type) {
    case 'string':
    case 'enum':
      return STORAGE_KIND.Text;
    case 'boolean':
      return STORAGE_KIND.Boolean;
    case 'number':
      return field instanceof z.ZodNumber && field.format === 'safeint'
        ? STORAGE_KIND.Integer
        : STORAGE_KIND.Real;
    default:
      throw new TypeError(`A row field of type ${type} has no storage kind`);
  }
};

type Storage = { readonly kind: StorageKind; readonly nullable: boolean };

/** How one row field is stored: its kind, and whether it may be null. */
export const storageOf = (field: z.core.$ZodType): Storage =>
  field instanceof z.ZodNullable
    ? { kind: kindOf(field.unwrap()), nullable: true }
    : { kind: kindOf(field), nullable: false };

/** The columns of a row schema in field order; `key` is the primary key's field. */
export const columnSpecsOf = <S extends z.ZodRawShape>(
  schema: z.ZodObject<S>,
  key: keyof S & string,
): readonly ColumnSpec[] => {
  const fields = Object.entries(schema.shape);
  if (!fields.some(([field]) => field === key)) {
    throw new TypeError(`The key ${key} is not a field of its row schema`);
  }
  return fields.map(([field, type]) => ({
    name: snakeOf(field),
    ...storageOf(type),
    primaryKey: field === key,
  }));
};

/** Column name per field of a row schema: the queries of a table spell its columns from it. */
export const columnNamesOf = <S extends z.ZodRawShape>(
  schema: z.ZodObject<S>,
): { readonly [K in keyof S]: string } =>
  Object.fromEntries(Object.keys(schema.shape).map((field) => [field, snakeOf(field)])) as {
    readonly [K in keyof S]: string;
  };
