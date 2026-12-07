import { z } from 'zod';

import { LOCALES, THEME_MODE, THEME_NAME, USER_STATUS, WEIGHT_UNIT } from './constants';
import {
  positiveSecondsSchema,
  timestampSchema,
  nullableTimestampSchema,
  uuidSchema,
} from './row-fields';

// Boundary shapes of the user tables (supabase/migrations/0001_profiles.sql). Types are
// inferred from these schemas; never hand-written twice.

export const profileSchema = z.object({
  id: uuidSchema,
  status: z.enum(USER_STATUS),
  createdAt: timestampSchema,
  deletedAt: nullableTimestampSchema,
  anonymizedAt: nullableTimestampSchema,
  linkReminderDismissed: z.boolean(),
});
export type Profile = z.infer<typeof profileSchema>;

export const userSettingsSchema = z.object({
  userId: uuidSchema,
  displayUnit: z.enum(WEIGHT_UNIT),
  defaultRestSec: positiveSecondsSchema,
  progressionEnabled: z.boolean(),
  soundEnabled: z.boolean(),
  vibrationEnabled: z.boolean(),
  /** A timed set past its target signals every this many seconds; null = no repeat (0048). */
  overtimeSignalSec: positiveSecondsSchema.nullable(),
  locale: z.enum(LOCALES).nullable(),
  theme: z.enum(THEME_NAME),
  themeMode: z.enum(THEME_MODE),
});
export type UserSettings = z.infer<typeof userSettingsSchema>;

/**
 * The whole `user_settings` row: the settings plus the server and LWW clocks (0014). Kept
 * apart from userSettingsSchema, whose fields are what UpdateSettings may patch.
 */
export const userSettingsRowSchema = userSettingsSchema.extend({
  updatedAt: timestampSchema,
  clientTs: timestampSchema,
});
export type UserSettingsRow = z.infer<typeof userSettingsRowSchema>;
