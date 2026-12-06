import { z } from 'zod';

import { BODY_WEIGHT_DECIMAL, type DecimalColumn, SET_WEIGHT_DECIMAL } from './constants';

// Field schemas shared by every row schema. Timestamps are ISO strings in UTC (Postgres
// timestamptz through PostgREST carries an offset); decimals match their numeric(p, s) column.

export const uuidSchema = z.uuid();
export const timestampSchema = z.iso.datetime({ offset: true });
export const nullableTimestampSchema = timestampSchema.nullable();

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
