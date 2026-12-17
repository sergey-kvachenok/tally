import { z } from 'zod';

import { REST_MIN_SEC, REST_NONE_SEC } from './constants';
import { noneOrAtLeastSchema } from './table-shape/scalar-domain';

// Field schemas shared by every row schema.

export const uuidSchema = z.uuid();

const HIGH_SURROGATE_MIN = 0xd800;
const LOW_SURROGATE_MIN = 0xdc00;
const LOW_SURROGATE_END = 0xe000;
const UNSTORABLE_TEXT_MESSAGE = 'unstorable_text';
const REST_TOO_SHORT_MESSAGE = 'rest_too_short';

/**
 * Text Postgres can store: no NUL and no lone surrogate (text and jsonb refuse both, and the
 * whole apply_commands call would fail). Validation refuses such text, it never cleans it.
 */
export const isStorableText = (text: string): boolean => {
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i);
    if (code === 0) return false;
    if (code >= HIGH_SURROGATE_MIN && code < LOW_SURROGATE_MIN) {
      const next = text.charCodeAt(i + 1);
      if (!(next >= LOW_SURROGATE_MIN && next < LOW_SURROGATE_END)) return false;
      i += 1;
    } else if (code >= LOW_SURROGATE_MIN && code < LOW_SURROGATE_END) return false;
  }
  return true;
};

/** Every text field a user or a client writes. */
export const textSchema = z.string().refine(isStorableText, { error: UNSTORABLE_TEXT_MESSAGE });

/** A rest in whole seconds: none, or at least REST_MIN_SEC. */
export const restSecondsSchema = noneOrAtLeastSchema(
  { none: REST_NONE_SEC, min: REST_MIN_SEC },
  REST_TOO_SHORT_MESSAGE,
);

/** The fraction digits of a stored timestamp: milliseconds, what Date.toISOString() writes. */
export const TIMESTAMP_FRACTION_DIGITS = 3;

/**
 * The earliest stored instant. PostgreSQL has no year 0 (a timestamptz refuses it), so a stored
 * timestamp starts at year 1; the four-digit year of the text form ends it at year 9999.
 */
export const TIMESTAMP_MIN = '0001-01-01T00:00:00.000Z';
const UNSUPPORTED_INSTANT_MESSAGE = 'unsupported_instant';

/**
 * A stored timestamp and a command's clientTs: canonical UTC (`Z`, no offset) with exactly
 * TIMESTAMP_FRACTION_DIGITS fraction digits, the form Date.toISOString() gives, from TIMESTAMP_MIN
 * on (the text is fixed-width, so text order is time order). Postgres writes timestamptz as text
 * with an offset, so server text is in another form until it is converted. The server accepts a
 * client's text by its own check (cmd_try_timestamptz); both run the corpus of
 * @tally/shared/corpora (decisions/deliberate-twins.md, "clientTs acceptance").
 */
export const timestampSchema = z.iso
  .datetime({ precision: TIMESTAMP_FRACTION_DIGITS })
  .refine((value) => value >= TIMESTAMP_MIN, { error: UNSUPPORTED_INSTANT_MESSAGE });

/**
 * The clocks a stored state row keeps (what each decides: decisions/data-model.md, "Access and
 * integrity"). Commands write a row without them; the stores fill and advance them.
 */
export const rowClockShape = { clientTs: timestampSchema, updatedAt: timestampSchema };
export type RowClockField = keyof typeof rowClockShape;
export const ROW_CLOCK_FIELDS = Object.keys(rowClockShape) as readonly RowClockField[];

/** The server's creation time of a row (now() on insert): no row clock, the phone never keeps it. */
export const ROW_CREATED_FIELD = 'createdAt';

/** The server's stored row adds its creation time to the row schema and the row clocks. */
export const rowCreatedShape = { [ROW_CREATED_FIELD]: timestampSchema };
