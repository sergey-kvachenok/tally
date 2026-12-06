import { z } from 'zod';

import { LOCALES, THEME_MODE, THEME_NAME, USER_STATUS, WEIGHT_UNIT } from './constants';

// Boundary shapes of the user tables (supabase/migrations/0001_profiles.sql). Types are
// inferred from these schemas; never hand-written twice.

export const uuidSchema = z.uuid();

export const profileSchema = z.object({
  id: uuidSchema,
  status: z.enum([USER_STATUS.Active, USER_STATUS.Blocked]),
  createdAt: z.iso.datetime(),
  deletedAt: z.iso.datetime().nullable(),
  anonymizedAt: z.iso.datetime().nullable(),
  linkReminderDismissed: z.boolean(),
});
export type Profile = z.infer<typeof profileSchema>;

export const userSettingsSchema = z.object({
  userId: uuidSchema,
  displayUnit: z.enum([WEIGHT_UNIT.Kg, WEIGHT_UNIT.Lb]),
  defaultRestSec: z.int().positive(),
  progressionEnabled: z.boolean(),
  soundEnabled: z.boolean(),
  vibrationEnabled: z.boolean(),
  locale: z.enum(LOCALES).nullable(),
  theme: z.enum([THEME_NAME.Chalk, THEME_NAME.Clay, THEME_NAME.Steel, THEME_NAME.Night]),
  themeMode: z.enum([THEME_MODE.System, THEME_MODE.Light, THEME_MODE.Dark]),
});
export type UserSettings = z.infer<typeof userSettingsSchema>;
