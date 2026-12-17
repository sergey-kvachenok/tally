import { z } from 'zod';

// A row-local domain that a Zod refine cannot show to a renderer, held as data: the factory
// freezes one descriptor, builds the refine from it, and remembers the schema and that refine; the
// storage mapper reads the descriptor back only for a schema whose one check is that refine
// (decisions/deliberate-twins.md, Allowed, "Row-local scalar domains").

/** A whole number that is either `none` or at least `min`. */
export type NoneOrAtLeast = { readonly none: number; readonly min: number };

type Built = { readonly descriptor: NoneOrAtLeast; readonly check: z.core.$ZodCheck };

/** The schemas noneOrAtLeastSchema built; private, so nothing else can register one. */
const BUILT = new WeakMap<z.core.$ZodType, Built>();

/**
 * A 32-bit integer (the range a Postgres integer holds) that is `domain.none` or at least
 * `domain.min`; anything else is refused with `error`.
 */
export const noneOrAtLeastSchema = (domain: NoneOrAtLeast, error: string): z.ZodNumberFormat => {
  const descriptor: NoneOrAtLeast = Object.freeze({ none: domain.none, min: domain.min });
  const schema = z
    .int32()
    .refine((value) => value === descriptor.none || value >= descriptor.min, { error });
  const [check] = schema._zod.def.checks ?? [];
  // refine() appends exactly one check to a schema that had none.
  if (check === undefined) throw new TypeError('The domain refine added no check');
  BUILT.set(schema, { descriptor, check });
  return schema;
};

/**
 * The descriptor of a schema noneOrAtLeastSchema built, when its checks are exactly the refine it
 * built; undefined for every other schema (a hand-built look-alike, a copy with a check added).
 */
export const noneOrAtLeastOf = (field: z.core.$ZodType): NoneOrAtLeast | undefined => {
  const built = BUILT.get(field);
  const checks = field._zod.def.checks ?? [];
  return built !== undefined && checks.length === 1 && checks[0] === built.check
    ? built.descriptor
    : undefined;
};
