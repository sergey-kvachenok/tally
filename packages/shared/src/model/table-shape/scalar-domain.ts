import { z } from 'zod';

import { isBlank, isStorableText, lengthOf } from '../storable-text';

// A row-local domain that a Zod refine cannot show to a renderer, held as data: a factory freezes
// one descriptor, builds the refine from it, and remembers the schema and that refine; the storage
// mapper reads the descriptor back only for a schema whose one check is that refine
// (decisions/deliberate-twins.md, Allowed, "Row-local scalar domains").

/** What a 32-bit integer, the only kind a column holds, runs from and to. */
export const INT32_MIN = -2_147_483_648;
export const INT32_MAX = 2_147_483_647;

export const DOMAIN_KIND = {
  NoneOrAtLeast: 'none_or_at_least',
  WholeBetween: 'whole_between',
  DecimalBetween: 'decimal_between',
  FilledText: 'filled_text',
  CalendarDay: 'calendar_day',
} as const;

/** A whole number that is either `none` or at least `min`. */
export type NoneOrAtLeast = { readonly none: number; readonly min: number };
/** A whole number from `min` to `max`, both included. */
export type WholeBetween = { readonly min: number; readonly max: number };
/** A number from `min` to `max` of at most `scale` decimals: more are refused, never rounded. */
export type DecimalBetween = WholeBetween & { readonly scale: number };
/** Text that is not blank, of at most `maxLength` characters (lengthOf). */
export type FilledText = { readonly maxLength: number };
/** A day of the calendar as YYYY-MM-DD, from `min` on. */
export type CalendarDay = { readonly min: string };

export type ScalarDomain =
  | ({ readonly kind: typeof DOMAIN_KIND.NoneOrAtLeast } & NoneOrAtLeast)
  | ({ readonly kind: typeof DOMAIN_KIND.WholeBetween } & WholeBetween)
  | ({ readonly kind: typeof DOMAIN_KIND.DecimalBetween } & DecimalBetween)
  | ({ readonly kind: typeof DOMAIN_KIND.FilledText } & FilledText)
  | ({ readonly kind: typeof DOMAIN_KIND.CalendarDay } & CalendarDay);

type Built = { readonly domain: ScalarDomain; readonly check: z.core.$ZodCheck };

/** The schemas the factories built; private, so nothing else can register one. */
const BUILT = new WeakMap<z.core.$ZodType, Built>();

/** Remembers `schema`, which refine() made of one that had no check, with its domain. */
const built = <S extends z.ZodType>(schema: S, domain: ScalarDomain): S => {
  const [check] = schema._zod.def.checks ?? [];
  if (check === undefined) throw new TypeError('The domain refine added no check');
  BUILT.set(schema, { domain, check });
  return schema;
};

/**
 * A 32-bit integer that is `none` or at least `min`; anything
 * else is refused with `error`.
 */
export const noneOrAtLeastSchema = (
  { none, min }: NoneOrAtLeast,
  error: string,
): z.ZodNumberFormat =>
  built(
    z.int32().refine((value) => value === none || value >= min, { error }),
    Object.freeze({ kind: DOMAIN_KIND.NoneOrAtLeast, none, min }),
  );

/** A 32-bit integer from `min` to `max`. */
export const wholeBetweenSchema = ({ min, max }: WholeBetween, error: string): z.ZodNumberFormat =>
  built(
    z.int32().refine((value) => value >= min && value <= max, { error }),
    Object.freeze({ kind: DOMAIN_KIND.WholeBetween, min, max }),
  );

const hasDecimals = (value: number, scale: number): boolean =>
  Number(value.toFixed(scale)) === value;

/** A number from `min` to `max` with at most `scale` decimals. */
export const decimalBetweenSchema = (
  { min, max, scale }: DecimalBetween,
  error: string,
): z.ZodNumber =>
  built(
    z
      .number()
      .refine((value) => value >= min && value <= max && hasDecimals(value, scale), { error }),
    Object.freeze({ kind: DOMAIN_KIND.DecimalBetween, min, max, scale }),
  );

/** Storable text (storable-text.ts) that is not blank and no longer than `maxLength`. */
export const filledTextSchema = ({ maxLength }: FilledText, error: string): z.ZodString =>
  built(
    z
      .string()
      .refine((text) => isStorableText(text) && !isBlank(text) && lengthOf(text) <= maxLength, {
        error,
      }),
    Object.freeze({ kind: DOMAIN_KIND.FilledText, maxLength }),
  );

const calendarDay = z.iso.date();

/** A day there is in the calendar, YYYY-MM-DD, not before `min`: the order of the texts is that of the days. */
export const calendarDaySchema = ({ min }: CalendarDay, error: string): z.ZodString =>
  built(
    z.string().refine((day) => calendarDay.safeParse(day).success && day >= min, { error }),
    Object.freeze({ kind: DOMAIN_KIND.CalendarDay, min }),
  );

/**
 * The domain of a schema a factory built, when its checks are exactly the refine it built;
 * undefined for every other schema (a hand-built look-alike, a copy with a check added).
 */
export const scalarDomainOf = (field: z.core.$ZodType): ScalarDomain | undefined => {
  const known = BUILT.get(field);
  const checks = field._zod.def.checks ?? [];
  return known !== undefined && checks.length === 1 && checks[0] === known.check
    ? known.domain
    : undefined;
};
