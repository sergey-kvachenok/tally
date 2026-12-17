import { z } from 'zod';

// A row-local domain that a Zod refine cannot show to a renderer, held as data: the Zod schema is
// built from the descriptor here and the storage mapper hands the same descriptor to every DDL
// renderer (decisions/deliberate-twins.md, Allowed, "Row-local scalar domains").

/** A whole number that is either `none` or at least `min`. */
export type NoneOrAtLeast = { readonly none: number; readonly min: number };

/** The descriptor of each schema noneOrAtLeastSchema built; the storage mapper reads it. */
export const NONE_OR_AT_LEAST_DOMAINS = z.registry<NoneOrAtLeast>();

/**
 * A 32-bit integer (the range a Postgres integer holds) that is `domain.none` or at least
 * `domain.min`; anything else is refused with `error`.
 */
export const noneOrAtLeastSchema = (domain: NoneOrAtLeast, error: string): z.ZodNumberFormat =>
  z
    .int32()
    .refine((value) => value === domain.none || value >= domain.min, { error })
    .register(NONE_OR_AT_LEAST_DOMAINS, domain);
