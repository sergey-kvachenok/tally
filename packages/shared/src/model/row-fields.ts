import { z } from 'zod';

import { BODY_WEIGHT_DECIMAL, type DecimalColumn, SET_WEIGHT_DECIMAL } from './constants';

// Field schemas shared by every row schema. Timestamps are ISO strings in UTC (Postgres
// timestamptz through PostgREST carries an offset); decimals match their numeric(p, s) column.

export const uuidSchema = z.uuid();
export const timestampSchema = z.iso.datetime({ offset: true });
export const nullableTimestampSchema = timestampSchema.nullable();

const HIGH_SURROGATE_MIN = 0xd800;
const LOW_SURROGATE_MIN = 0xdc00;
const LOW_SURROGATE_END = 0xe000;
export const UNSTORABLE_TEXT_MESSAGE = 'unstorable_text';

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

/** The smallest step of the column: 10^-scale (parsed from text, so exact). */
export const decimalStep = ({ scale }: DecimalColumn): number => Number(`1e-${String(scale)}`);

/** The largest absolute value the column holds: precision - scale nines, scale nines. */
export const decimalMax = ({ precision, scale }: DecimalColumn): number =>
  Number(`${'9'.repeat(precision - scale)}.${'9'.repeat(scale)}`);

/** A number the numeric(precision, scale) column stores as is: no rounding, no overflow. */
export const decimalSchema = (column: DecimalColumn) =>
  z.number().multipleOf(decimalStep(column)).min(-decimalMax(column)).max(decimalMax(column));

export const weightKgSchema = decimalSchema(SET_WEIGHT_DECIMAL);
export const bodyWeightKgSchema = decimalSchema(BODY_WEIGHT_DECIMAL).positive();
export const positiveSecondsSchema = z.int().positive();
export const nonNegativeSecondsSchema = z.int().nonnegative();
export const positionSchema = z.int().nonnegative();

/** Columns of every user-owned state table: client id, owner, server clocks, LWW clock. */
export const ownedRowSchema = z.object({
  id: uuidSchema,
  userId: uuidSchema,
  createdAt: timestampSchema,
  updatedAt: timestampSchema,
  clientTs: timestampSchema,
});

/** Immutable owned rows (versions, rounds): written once, no updated_at. */
export const ownedImmutableRowSchema = z.object({
  id: uuidSchema,
  userId: uuidSchema,
  createdAt: timestampSchema,
  clientTs: timestampSchema,
});
