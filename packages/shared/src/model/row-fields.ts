import { z } from 'zod';

import { REST_MIN_SEC, REST_NONE_SEC } from './constants';
import {
  calendarDaySchema,
  INT32_MAX,
  noneOrAtLeastSchema,
  wholeBetweenSchema,
} from './table-shape/scalar-domain';

// Field schemas shared by every row schema.

export const uuidSchema = z.uuid();

const REST_TOO_SHORT_MESSAGE = 'rest_too_short';

/** A rest in whole seconds: none, or at least REST_MIN_SEC. */
export const restSecondsSchema = noneOrAtLeastSchema(
  { none: REST_NONE_SEC, min: REST_MIN_SEC },
  REST_TOO_SHORT_MESSAGE,
);

/** The place in a list the requirements do not bound, counted from 0. */
export const placeSchemaOf = (error: string): z.ZodNumberFormat =>
  wholeBetweenSchema({ min: 0, max: INT32_MAX }, error);

/** The fraction digits of a stored timestamp: milliseconds, what Date.toISOString() writes. */
const TIMESTAMP_FRACTION_DIGITS = 3;

/**
 * The earliest stored instant: the calendar has no year 0. The four-digit year of the text form ends it
 * at year 9999.
 */
export const TIMESTAMP_MIN = '0001-01-01T00:00:00.000Z';
const UNSUPPORTED_INSTANT_MESSAGE = 'unsupported_instant';

/**
 * A stored timestamp: canonical UTC (`Z`, no offset) with exactly
 * TIMESTAMP_FRACTION_DIGITS fraction digits, the form Date.toISOString() gives, from TIMESTAMP_MIN
 * on (the text is fixed-width, so text order is time order).
 */
export const timestampSchema = z.iso
  .datetime({ precision: TIMESTAMP_FRACTION_DIGITS })
  .refine((value) => value >= TIMESTAMP_MIN, { error: UNSUPPORTED_INSTANT_MESSAGE });

/** The day of a text Date.toISOString() gives, which is that of UTC: YYYY-MM-DD. */
export const isoDayOf = (timestamp: string): string => timestamp.slice(0, 'YYYY-MM-DD'.length);

const NOT_A_DAY_MESSAGE = 'not_a_day';

/** A day of the calendar in the place where the user was, without a time or a zone. */
export const localDaySchema = calendarDaySchema(
  { min: isoDayOf(TIMESTAMP_MIN) },
  NOT_A_DAY_MESSAGE,
);
