import { z } from 'zod';

import { snakeOf } from '../column-case';

// Table shapes come from the Zod row schemas (their owner): a column per field, named by the one
// spelling rule (column-case.ts), stored by the field's kind. The kinds name no database, so
// every DDL renderer and the row mapper read the same spec.

export const STORAGE_KIND = {
  Text: 'text',
  Integer: 'integer',
  Boolean: 'boolean',
} as const;
export type StorageKind = (typeof STORAGE_KIND)[keyof typeof STORAGE_KIND];

export type ColumnSpec = {
  readonly name: string;
  readonly kind: StorageKind;
  readonly nullable: boolean;
  readonly primaryKey: boolean;
};

type Storage = { readonly kind: StorageKind; readonly nullable: boolean };

/**
 * How one row field is stored: its kind, and whether it may be null. The one reader of Zod's
 * internals. It supports only the forms the row schemas use (strings of any format, enums of
 * strings, booleans, safe integers, each optionally nullable, with validating checks only) and
 * refuses every other form loudly, never guessing: a check that changes the value (Zod's
 * overwrite checks: overwrite, trim, toLowerCase, ...) is refused too, since the stored value
 * would not be the one the kind promises. column-spec.test.ts probes each form, so a Zod update
 * that changes them fails there.
 */
export const storageOf = (field: z.core.$ZodType): Storage => {
  const nullable = field instanceof z.ZodNullable;
  const inner: z.core.$ZodType = field instanceof z.ZodNullable ? field.unwrap() : field;
  const type = inner._zod.def.type;
  const overwrites = [field, inner].some((part) =>
    (part._zod.def.checks ?? []).some((check) => check instanceof z.core.$ZodCheckOverwrite),
  );
  if (overwrites) throw new TypeError(`A row field of type ${type} changes its value in a check`);
  if (type === 'string') return { kind: STORAGE_KIND.Text, nullable };
  if (type === 'boolean') return { kind: STORAGE_KIND.Boolean, nullable };
  if (inner instanceof z.ZodEnum && inner.options.every((value) => typeof value === 'string')) {
    return { kind: STORAGE_KIND.Text, nullable };
  }
  if (inner instanceof z.ZodNumber && inner.format === 'safeint') {
    return { kind: STORAGE_KIND.Integer, nullable };
  }
  throw new TypeError(`A row field of type ${type} has no storage kind`);
};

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
