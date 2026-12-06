import { z } from 'zod';

// Field schemas shared by every row schema. Timestamps are ISO strings in UTC (Postgres
// timestamptz through PostgREST carries an offset); weights are kilograms with 0.01 precision.

export const uuidSchema = z.uuid();
export const timestampSchema = z.iso.datetime({ offset: true });
export const nullableTimestampSchema = timestampSchema.nullable();

export const weightKgSchema = z.number().multipleOf(0.01);
export const positiveWeightKgSchema = weightKgSchema.positive();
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
