import { z } from 'zod';

import {
  ROUND_ITEM_STATUS,
  TEMPLATE_NAME_MAX_LENGTH,
  WEEKDAY_MAX,
  WEEKDAY_MIN,
} from './program-constants';
import {
  nullableTimestampSchema,
  ownedImmutableRowSchema,
  ownedRowSchema,
  positionSchema,
  textSchema,
  timestampSchema,
  uuidSchema,
} from './row-fields';
import { noteTextSchema } from './template';

// Rows of the program tables (0006): cycle, positions, periods, rounds, round items.

export const programSchema = ownedRowSchema.extend({
  name: textSchema.min(1).max(TEMPLATE_NAME_MAX_LENGTH),
  note: noteTextSchema.nullable(),
  archivedAt: nullableTimestampSchema,
});
export type Program = z.infer<typeof programSchema>;

export const programPositionSchema = ownedRowSchema.extend({
  programId: uuidSchema,
  templateId: uuidSchema,
  position: positionSchema,
  preferredWeekday: z.int().min(WEEKDAY_MIN).max(WEEKDAY_MAX).nullable(),
  removedAt: nullableTimestampSchema,
});
export type ProgramPosition = z.infer<typeof programPositionSchema>;

export const programPeriodSchema = ownedRowSchema.extend({
  programId: uuidSchema,
  startedAt: timestampSchema,
  endedAt: nullableTimestampSchema,
});
export type ProgramPeriod = z.infer<typeof programPeriodSchema>;

export const programRoundSchema = ownedImmutableRowSchema.extend({
  periodId: uuidSchema,
  roundNo: z.int().positive(),
  startedAt: timestampSchema,
});
export type ProgramRound = z.infer<typeof programRoundSchema>;

export const programRoundItemSchema = ownedRowSchema.extend({
  roundId: uuidSchema,
  positionId: uuidSchema,
  status: z.enum(ROUND_ITEM_STATUS),
  workoutId: uuidSchema.nullable(),
  skippedAt: nullableTimestampSchema,
});
export type ProgramRoundItem = z.infer<typeof programRoundItemSchema>;
