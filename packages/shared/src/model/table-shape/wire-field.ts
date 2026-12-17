import { z } from 'zod';

import { STORAGE_KIND, storageOf } from './storage-of';

// How a field of a wire object (an envelope, a row change, a stored row) travels as JSON, read
// from its Zod schema: a scalar is stored as storageOf reads it; a record is a JSON object and an
// array a JSON array; a string literal is text. The server's map of the wire keys is rendered
// from this (supabase/schema/wire-fields.ts). Any other form is refused, never guessed.

export const WIRE_KIND = { ...STORAGE_KIND, Object: 'object', Array: 'array' } as const;
export type WireKind = (typeof WIRE_KIND)[keyof typeof WIRE_KIND];

export type WireField = {
  readonly field: string;
  readonly kind: WireKind;
  readonly nullable: boolean;
  /** Present in every form of the object (every variant of a union, never optional). */
  readonly required: boolean;
};

type WireSchema = z.ZodObject | z.ZodDiscriminatedUnion<readonly z.ZodObject[]>;

const kindOf = (field: z.core.$ZodType): Omit<WireField, 'field' | 'required'> => {
  if (field instanceof z.ZodRecord) return { kind: WIRE_KIND.Object, nullable: false };
  if (field instanceof z.ZodArray) return { kind: WIRE_KIND.Array, nullable: false };
  if (field instanceof z.ZodLiteral && field.values.size === 1) {
    const [value]: readonly unknown[] = [...field.values];
    if (typeof value === 'string') return { kind: WIRE_KIND.Text, nullable: false };
  }
  const { kind, nullable } = storageOf(field);
  return { kind, nullable };
};

/** The fields of one object variant: optional ones unwrapped and marked. */
const variantFields = (variant: z.ZodObject): WireField[] =>
  // A ZodObject without its shape parameter types its fields as any; each is a Zod schema.
  Object.entries(variant.shape as Readonly<Record<string, z.core.$ZodType>>).map(
    ([field, type]) => {
      if (!(type instanceof z.ZodOptional)) return { field, ...kindOf(type), required: true };
      const inner: z.core.$ZodType = type.def.innerType;
      return { field, ...kindOf(inner), required: false };
    },
  );

/**
 * The fields of a wire object in declaration order. A field of a union is required only when
 * every variant has it, and must travel the same way in each.
 */
export const wireFieldsOf = (schema: WireSchema): readonly WireField[] => {
  const variants = schema instanceof z.ZodObject ? [schema] : schema.options;
  const fields = new Map<string, WireField>();
  const seen = new Map<string, number>();
  for (const variant of variants) {
    for (const entry of variantFields(variant)) {
      const known = fields.get(entry.field);
      if (known !== undefined && (known.kind !== entry.kind || known.nullable !== entry.nullable)) {
        throw new TypeError(`${entry.field} travels as ${known.kind} and as ${entry.kind}`);
      }
      fields.set(entry.field, { ...entry, required: (known?.required ?? true) && entry.required });
      seen.set(entry.field, (seen.get(entry.field) ?? 0) + 1);
    }
  }
  return [...fields.values()].map((entry) => ({
    ...entry,
    required: entry.required && seen.get(entry.field) === variants.length,
  }));
};
