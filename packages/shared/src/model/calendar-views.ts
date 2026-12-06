import { z } from 'zod';

import { nullableTimestampSchema, timestampSchema, uuidSchema } from './row-fields';
import { FINISH_KIND } from './workout-constants';

// Rows of the workout-level views (0012): totals, calendar, month line, program card.

const workoutTotalsSchema = z.object({
  userId: uuidSchema,
  workoutId: uuidSchema,
  templateId: uuidSchema.nullable(),
  templateName: z.string().nullable(),
  startedAt: timestampSchema,
  totalSec: z.int().nullable(),
  netSec: z.int().nullable(),
  setsDone: z.int().nonnegative(),
  volumeKg: z.number(),
});

/** `v_workout_summary`: the finish screen and history header. */
export const workoutSummarySchema = workoutTotalsSchema.extend({
  finishedAt: nullableTimestampSchema,
  finishKind: z.enum(FINISH_KIND).nullable(),
  pausedSec: z.int().nonnegative(),
  exercisesDone: z.int().nonnegative(),
  exercisesSkipped: z.int().nonnegative(),
  setsNotDone: z.int().nonnegative(),
});
export type WorkoutSummary = z.infer<typeof workoutSummarySchema>;

/** `v_calendar_days`: one row per finished workout with its UTC day. */
export const calendarDaySchema = workoutTotalsSchema.extend({ day: z.iso.date() });
export type CalendarDay = z.infer<typeof calendarDaySchema>;

/** `v_month_totals`: the line above the calendar. */
export const monthTotalsSchema = z.object({
  userId: uuidSchema,
  month: z.iso.date(),
  workouts: z.int().nonnegative(),
  totalSec: z.int().nonnegative(),
  volumeKg: z.number(),
});
export type MonthTotals = z.infer<typeof monthTotalsSchema>;

/** `v_program_period_stats`: the program card numbers. */
export const programPeriodStatsSchema = z.object({
  userId: uuidSchema,
  periodId: uuidSchema,
  programId: uuidSchema,
  startedAt: timestampSchema,
  endedAt: nullableTimestampSchema,
  weeks: z.int().nonnegative(),
  workouts: z.int().nonnegative(),
  currentRound: z.int().positive().nullable(),
});
export type ProgramPeriodStats = z.infer<typeof programPeriodStatsSchema>;
